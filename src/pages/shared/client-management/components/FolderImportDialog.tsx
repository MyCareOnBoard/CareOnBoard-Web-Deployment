import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { AlertTriangle, CheckCircle2, FileText, FolderOpen, FolderUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { classifyClientDocumentViaApi } from "@/lib/api/gemini";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Routes } from "@/routes/constants";
import { useAuth } from "@/utils/auth";
import { useToast } from "@/hooks/use-toast";
import { useGoogleMapsDemand } from "@/providers/GoogleMapsProvider";
import { notifyClientImportReview } from "@/lib/api/client-import-review";
import { listServices } from "@/lib/api/services";
import { createInitialDocs, type DocKey } from "../types/formData";
import { createClientFromFolder, FolderCreateError, isAbortError } from "../utils/folderAutoCreate";
import { announceClientImportReviewChange, IMPORT_REVIEW_PARAM } from "./ClientImportReview";
import {
  FOLDER_IMPORT_MAX_CLIENTS,
  FOLDER_IMPORT_PARAM,
  folderImportSession,
  classifyUnmatchedFiles,
  countUnmatchedFiles,
  folderMatchesClientName,
  groupFolderFiles,
  isClassifyOff,
  mergeClassifiedFiles,
  setFolderFileDocKey,
  type FolderImportClient,
  type FolderImportMode,
  type FolderImportResult,
} from "../utils/folderImport";

/** Clients read and saved at the same time; each read can take 30–60 seconds. */
const CREATE_CONCURRENCY = 2;

const MAX_DROPPED_FILES = 2000;

const CHECK_STOPPED_NOTE = "Stopped checking file contents — the rest keep their name-based guess.";

function withPath(file: File, path: string): File {
  Object.defineProperty(file, "relativePath", { value: path.replace(/^\/+/, ""), configurable: true });
  return file;
}

/** Walk dropped folders (browsers only expose them through the entries API). */
async function filesFromDrop(dataTransfer: DataTransfer): Promise<File[]> {
  const entries = Array.from(dataTransfer.items || [])
    .map(item => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => Boolean(entry));
  if (!entries.length) return Array.from(dataTransfer.files || []);
  const files: File[] = [];
  const walk = async (entry: FileSystemEntry): Promise<void> => {
    if (files.length >= MAX_DROPPED_FILES) return;
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      files.push(withPath(file, entry.fullPath || file.name));
      return;
    }
    if (!entry.isDirectory) return;
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries returns results in batches until it returns an empty list.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) break;
      for (const child of batch) await walk(child);
    }
  };
  for (const entry of entries) await walk(entry);
  return files;
}

const modeLabels: Record<FolderImportMode, string> = { ddd: "DDD", hha: "HHA", sc: "Support Coordination" };

type RunState = { phase: "waiting" | "working"; message?: string };

export default function FolderImportDialog({ mode, allowedModes = ["ddd", "hha"], existingClientNames = [], triggerClassName, onClientsCreated }: {
  /** The agency's current program view; null lets the user choose DDD or HHA. */
  mode: FolderImportMode | null;
  allowedModes?: FolderImportMode[];
  existingClientNames?: string[];
  triggerClassName?: string;
  /** Called after a batch creates at least one client, e.g. to refresh the client list. */
  onClientsCreated?: () => void;
}) {
  useGoogleMapsDemand();
  const navigate = useNavigate();
  const { toast } = useToast();
  const owner = useAuth().user?.uid;
  const [searchParams, setSearchParams] = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const runRef = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [chosenMode, setChosenMode] = useState<FolderImportMode>(() => mode ?? folderImportSession.get(owner)?.mode ?? allowedModes[0] ?? "ddd");
  // Keep an unfinished batch when the user comes back to the clients list.
  const [clients, setClients] = useState<FolderImportClient[] | null>(() => {
    const session = folderImportSession.get(owner);
    return session && (!mode || session.mode === mode) ? session.clients : null;
  });
  const [created, setCreated] = useState<Record<string, string>>(() => folderImportSession.get(owner)?.created ?? {});
  const [results, setResults] = useState<Record<string, FolderImportResult>>(() => folderImportSession.get(owner)?.results ?? {});
  const [running, setRunning] = useState<Record<string, RunState> | null>(null);
  const [lastRun, setLastRun] = useState<{ created: number; failed: number } | null>(null);
  const [folderName, setFolderName] = useState(() => folderImportSession.get(owner)?.folderName ?? "");
  const [dragActive, setDragActive] = useState(false);
  const [reading, setReading] = useState(false);
  /** Files checked so far while unmatched files are classified; null when not checking. */
  const [checkProgress, setCheckProgress] = useState<{ done: number; total: number } | null>(null);
  const classifying = Boolean(checkProgress);
  const classifyRef = useRef<AbortController | null>(null);
  /** The check ended on a rate limit, permission, or outage reply before every file was read. */
  const [checkStopped, setCheckStopped] = useState(false);
  /** Screen-reader text for the check: set at its start and end only, not per file. */
  const [checkAnnouncement, setCheckAnnouncement] = useState("");
  const createAllRef = useRef<HTMLButtonElement>(null);
  const anotherFolderRef = useRef<HTMLButtonElement>(null);
  const focusAfterSkipRef = useRef(false);
  const [error, setError] = useState("");
  const activeMode = mode ?? chosenMode;
  const busy = Boolean(running);

  // Stop reading files if the page goes away mid-batch; saved clients stay saved.
  useEffect(() => () => { runRef.current?.abort(); classifyRef.current?.abort(); }, []);

  // A client saved through the form sends the user back here with ?folderImport=resume.
  useEffect(() => {
    if (searchParams.get(FOLDER_IMPORT_PARAM) !== "resume") return;
    const session = folderImportSession.get(owner);
    if (session && (!mode || session.mode === mode)) {
      setChosenMode(session.mode);
      setClients(session.clients);
      setCreated(session.created);
      setResults(session.results);
      setFolderName(session.folderName);
      setOpen(true);
    }
    const next = new URLSearchParams(searchParams);
    next.delete(FOLDER_IMPORT_PARAM);
    setSearchParams(next, { replace: true });
  }, [mode, owner, searchParams, setSearchParams]);

  // webkitdirectory isn't in React's input typings, so set it when the input mounts.
  const setFolderInput = useCallback((node: HTMLInputElement | null) => {
    inputRef.current = node;
    node?.setAttribute("webkitdirectory", "");
    node?.setAttribute("directory", "");
  }, []);

  const loadFiles = useCallback((files: File[]) => {
    setError("");
    const groups = groupFolderFiles(files, activeMode).filter(group => group.files.length || group.skipped.length);
    if (!groups.some(group => group.files.length)) {
      setError("No PDF, JPEG, PNG, or WebP files were found in that folder.");
      return;
    }
    const limited = groups.slice(0, FOLDER_IMPORT_MAX_CLIENTS);
    if (groups.length > limited.length) setError(`Only the first ${FOLDER_IMPORT_MAX_CLIENTS} client folders are listed. Import the rest in another batch.`);
    const firstPath = (files[0] as File & { relativePath?: string }).relativePath || files[0]?.webkitRelativePath || "";
    if (!owner) return;
    const name = firstPath.includes("/") ? firstPath.replace(/^\/+/, "").split("/")[0] : "Selected files";
    setFolderName(name);
    folderImportSession.start(owner, activeMode, name, limited);
    setClients(limited);
    setCreated({});
    setResults({});
    setLastRun(null);
    // Files whose names matched no slot: read their content (no-op while the server has it off).
    classifyRef.current?.abort();
    setCheckStopped(false);
    setCheckAnnouncement("");
    const total = countUnmatchedFiles(limited);
    if (activeMode === "sc" || !total || isClassifyOff()) {
      setCheckProgress(null);
      return;
    }
    const controller = new AbortController();
    classifyRef.current = controller;
    setCheckProgress({ done: 0, total });
    setCheckAnnouncement(`Checking ${total === 1 ? "1 file" : `${total} files`} whose names don't say what they are.`);
    const type = activeMode;
    const started = folderImportSession.get(owner);
    let stoppedEarly = false;
    void classifyUnmatchedFiles(limited, type, file => classifyClientDocumentViaApi(file, { type, signal: controller.signal }), {
      signal: controller.signal,
      onProgress: (done, all) => { if (!controller.signal.aborted) setCheckProgress({ done, total: all }); },
      onStoppedEarly: () => { stoppedEarly = true; },
    })
      .then(next => {
        // A new folder or reset replaced the session; drop these results. Skip or leaving
        // the page keeps the answers already in.
        const current = folderImportSession.get(owner);
        if (!current || current !== started) return;
        // Merge per file so slots the user picked during the check stay as chosen.
        const merged = mergeClassifiedFiles(current.clients, next, type);
        folderImportSession.setClients(merged);
        setClients(merged);
      })
      .finally(() => {
        if (classifyRef.current !== controller) return;
        classifyRef.current = null;
        setCheckProgress(null);
        setCheckStopped(stoppedEarly);
        setCheckAnnouncement(stoppedEarly ? CHECK_STOPPED_NOTE : "Finished checking file contents.");
      });
  }, [activeMode, owner]);

  /** The user's slot for one file. */
  const chooseDocKey = (clientId: string, path: string, value: string) => {
    if (!clients) return;
    const next = clients.map(client => client.id === clientId ? setFolderFileDocKey(client, path, value === "none" ? null : value as DocKey, activeMode) : client);
    folderImportSession.setClients(next);
    setClients(next);
  };

  const docTitles = useMemo(() => {
    if (activeMode === "sc") return {} as Record<string, string>;
    return Object.fromEntries(createInitialDocs(activeMode).map(doc => [doc.key, doc.title])) as Record<string, string>;
  }, [activeMode]);

  const duplicateOf = useCallback((client: FolderImportClient) => folderMatchesClientName(client.name, existingClientNames), [existingClientNames]);

  /** Fallback for a folder that could not be created directly. */
  const startClient = (client: FolderImportClient) => {
    setOpen(false);
    navigate(`${Routes.agency.addClient}?${FOLDER_IMPORT_PARAM}=${encodeURIComponent(client.id)}`);
  };

  /** Read each client's documents and create the client straight away, two at a time. */
  const createClients = async (batch: FolderImportClient[]) => {
    if (!clients || busy || !batch.length) return;
    const controller = new AbortController();
    runRef.current = controller;
    // The session object lives until a new folder or reset; merging check results swaps
    // only its clients array, so compare the session itself.
    const batchSession = folderImportSession.get(owner);
    const ownsSession = () => Boolean(batchSession) && folderImportSession.get(owner) === batchSession;
    setLastRun(null);
    setRunning(Object.fromEntries(batch.map(client => [client.id, { phase: "waiting" } as RunState])));
    const setPhase = (id: string, state: RunState) => setRunning(previous => previous ? { ...previous, [id]: state } : previous);
    let hhaServices: Awaited<ReturnType<typeof listServices>> | undefined;
    if (activeMode === "hha") hhaServices = await listServices({ program: "hha", limit: 200 }).catch(() => []);
    const newIds: string[] = [];
    let failed = 0;
    const queue = [...batch];
    const worker = async () => {
      for (let client = queue.shift(); client && !controller.signal.aborted; client = queue.shift()) {
        const current = client;
        setPhase(current.id, { phase: "working", message: "Starting" });
        let result: FolderImportResult;
        try {
          const saved = await createClientFromFolder(current, activeMode, {
            folderName, signal: controller.signal, hhaServices,
            onProgress: message => setPhase(current.id, { phase: "working", message }),
          });
          newIds.push(saved.clientId);
          result = { status: "created", name: saved.name, notes: saved.notes, documentError: saved.documentError };
          if (ownsSession()) folderImportSession.markCreated(current.id, saved.clientId);
          setCreated(previous => ({ ...previous, [current.id]: saved.clientId }));
        } catch (cause) {
          if (isAbortError(cause) || controller.signal.aborted) break;
          failed += 1;
          const response = (cause as { response?: { data?: { error?: string; message?: string } } }).response?.data;
          result = { status: "failed", message: cause instanceof FolderCreateError ? cause.message : response?.error || response?.message || (cause instanceof Error && cause.message) || "The client could not be created." };
        }
        if (ownsSession()) folderImportSession.setResult(current.id, result);
        setResults(previous => ({ ...previous, [current.id]: result }));
        setRunning(previous => {
          if (!previous) return previous;
          const { [current.id]: _done, ...rest } = previous;
          return rest;
        });
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(CREATE_CONCURRENCY, batch.length) }, worker));
    } finally {
      if (runRef.current === controller) runRef.current = null;
      setRunning(null);
    }
    if (!newIds.length) {
      if (!controller.signal.aborted) setLastRun({ created: 0, failed });
      return;
    }
    setLastRun({ created: newIds.length, failed });
    onClientsCreated?.();
    announceClientImportReviewChange();
    // One notification for the batch; the banner on the clients page lists them too.
    for (let start = 0; start < newIds.length; start += 50) {
      await notifyClientImportReview(newIds.slice(start, start + 50), folderName).catch(() => undefined);
    }
    toast({ title: newIds.length === 1 ? "1 client created" : `${newIds.length} clients created`, description: "They are saved as pending. Review each one before activating.", variant: "success" });
  };

  const stop = () => runRef.current?.abort();

  /** Stop checking file contents; name-based guesses and the user's picks stay. */
  const skipCheck = () => {
    classifyRef.current?.abort();
    classifyRef.current = null;
    setCheckProgress(null);
    setCheckAnnouncement("Skipped checking file contents. Files keep their name-based guess.");
    // The Skip button goes away; keep focus in the dialog.
    focusAfterSkipRef.current = true;
  };

  useEffect(() => {
    if (checkProgress || !focusAfterSkipRef.current) return;
    focusAfterSkipRef.current = false;
    (createAllRef.current ?? anotherFolderRef.current)?.focus();
  }, [checkProgress]);

  const reset = () => {
    if (busy) return;
    classifyRef.current?.abort();
    classifyRef.current = null;
    setCheckProgress(null);
    setCheckStopped(false);
    setCheckAnnouncement("");
    folderImportSession.clear();
    setClients(null);
    setCreated({});
    setResults({});
    setLastRun(null);
    setError("");
  };

  const createdCount = clients?.filter(client => created[client.id]).length ?? 0;
  const pendingClients = clients?.filter(client => !created[client.id] && client.files.length && !duplicateOf(client)) ?? [];
  const reviewLink = `${Routes.agency.clients}?${IMPORT_REVIEW_PARAM}=1`;

  return <>
    <Button type="button" variant="outline" size="lg" className={triggerClassName ?? "gap-2"} onClick={() => setOpen(true)}>
      <FolderUp className="h-5 w-5" aria-hidden="true" />Import from folder
    </Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[90vh] w-[min(96vw,720px)] flex-col gap-4 p-5">
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle className="text-lg font-semibold text-[#10141a]">Import clients from a folder</DialogTitle>
          <DialogDescription className="text-[12px] leading-5 text-[#5c6368]">
            Put each client's documents in their own subfolder (for example Clients/Jane Doe/ISP.pdf), then pick the parent folder. Picking one client's folder works too. Each {modeLabels[activeMode]} client is created straight from their documents, with the documents attached, and saved as pending so you can review it before activating.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
          {!clients ? <>
            {!mode && allowedModes.length > 1 && <fieldset className="space-y-2">
              <legend className="text-[13px] font-semibold text-[#10141a]">Client type</legend>
              <div className="flex flex-wrap gap-2">
                {allowedModes.map(option => <label key={option} className={cn("flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border px-4 text-[13px] font-medium", chosenMode === option ? "border-[#007679] bg-[#e0f3f3] text-[#005c5e]" : "border-[#dce6e7] text-[#4b6266]")}>
                  <input type="radio" name="folder-import-mode" value={option} checked={chosenMode === option} onChange={() => setChosenMode(option)} />
                  {modeLabels[option]}
                </label>)}
              </div>
            </fieldset>}
            <div
              role="presentation"
              className={cn("rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-colors", dragActive ? "border-[#007679] bg-[#e0f3f3]" : "border-[#dce6e7] bg-[#f8fafb]")}
              onDragEnter={event => { event.preventDefault(); setDragActive(true); }}
              onDragOver={event => { event.preventDefault(); setDragActive(true); }}
              onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragActive(false); }}
              onDrop={event => {
                event.preventDefault();
                setDragActive(false);
                setReading(true);
                void filesFromDrop(event.dataTransfer)
                  .then(files => (files.length ? loadFiles(files) : setError("That folder is empty.")))
                  .catch(() => setError("The folder could not be read. Try Choose folder instead."))
                  .finally(() => setReading(false));
              }}
            >
              <FolderOpen className="mx-auto mb-3 h-10 w-10 text-[#007679]" aria-hidden="true" />
              <p className="text-[14px] font-semibold text-[#10141a]">{reading ? "Reading folder…" : "Drop a folder here"}</p>
              <p className="mb-4 text-[12px] text-[#5c6368]">PDF, JPEG, PNG, or WebP files up to 10 MB each</p>
              <input ref={setFolderInput} type="file" multiple tabIndex={-1} className="sr-only" id="folder-import-input" aria-label="Choose folder"
                onChange={event => { const files = Array.from(event.target.files || []); event.target.value = ""; if (files.length) loadFiles(files); }} />
              <Button type="button" disabled={reading} onClick={() => inputRef.current?.click()}>Choose folder</Button>
            </div>
          </> : <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-[#4b6266]">
                <span className="font-semibold text-[#10141a]">{clients.length} {clients.length === 1 ? "client" : "clients"}</span>{folderName ? ` in ${folderName}` : ""} · {createdCount} created · {modeLabels[activeMode]}
              </p>
              <div className="flex flex-wrap gap-2">
                {busy
                  ? <Button type="button" variant="outline" className="h-10" onClick={stop}>Stop</Button>
                  : <Button ref={anotherFolderRef} type="button" variant="outline" className="h-10" onClick={reset}>Choose another folder</Button>}
                {(busy || pendingClients.length > 0) && <Button ref={createAllRef} type="button" className="h-10 gap-2" disabled={busy || classifying} onClick={() => void createClients(pendingClients)}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {busy ? "Creating clients…" : pendingClients.length === 1 ? "Create 1 client" : `Create ${pendingClients.length} clients`}
                </Button>}
              </div>
            </div>
            {checkProgress && !busy && <div className="flex items-center gap-1.5 rounded-xl bg-[#f1f8f8] px-3 py-2 text-[12px] text-[#335d61]">
              <p className="flex min-w-0 flex-1 items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />Checking files whose names don't say what they are… {checkProgress.done} of {checkProgress.total} checked</p>
              <Button type="button" variant="ghost" size="sm" className="h-10 shrink-0 text-[12px]" aria-label="Skip checking file contents" onClick={skipCheck}>Skip</Button>
            </div>}
            {checkStopped && !checkProgress && !busy && <p className="rounded-xl bg-[#f1f8f8] px-3 py-2 text-[12px] text-[#335d61]">{CHECK_STOPPED_NOTE}</p>}
            {busy && <p role="status" className="rounded-xl bg-[#f1f8f8] px-3 py-2 text-[12px] text-[#335d61]">Reading documents can take 30–60 seconds per client. Keep this page open until it finishes. Clients already created stay saved if you stop.</p>}
            {lastRun && !busy && <div role="status" className={cn("rounded-xl border px-3 py-3 text-[13px]", lastRun.created ? "border-amber-300 bg-amber-50 text-[#5c4a1e]" : "border-red-200 bg-red-50 text-red-700")}>
              {lastRun.created
                ? <><p className="font-semibold text-[#10141a]">{lastRun.created === 1 ? "1 client was created" : `${lastRun.created} clients were created`}{lastRun.failed ? `, ${lastRun.failed} could not be` : ""}.</p>
                  <p className="mt-0.5">They are saved as pending and marked for review. Check each one against its documents, fill in what is missing, then activate it.</p>
                  <Link className="mt-1 inline-block font-semibold text-[#00838a] underline-offset-2 hover:underline" to={reviewLink} onClick={() => setOpen(false)}>Review new clients</Link></>
                : <p>No clients were created. Check the messages below, or set them up in the form.</p>}
            </div>}
            <ul aria-label="Clients found in the folder" className="space-y-3">
              {clients.map(client => {
                const savedId = created[client.id];
                const result = results[client.id];
                const state = running?.[client.id];
                const duplicate = duplicateOf(client);
                const autofill = new Set(Object.values(client.autofillFiles));
                return <li key={client.id} className="rounded-2xl border border-[#dce6e7] bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[14px] font-semibold text-[#10141a] [overflow-wrap:anywhere]">{result?.name && result.name !== client.name ? `${result.name} (${client.name})` : client.name}</h3>
                      <p className="text-[12px] text-[#617579]">{client.files.length} {client.files.length === 1 ? "document" : "documents"}{client.skipped.length ? ` · ${client.skipped.length} skipped` : ""}</p>
                      {duplicate && !savedId && <p className="mt-1 flex items-center gap-1 text-[12px] font-medium text-amber-800"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />A client with this name already exists, so it is left out of Create. Check before creating another.</p>}
                    </div>
                    {savedId
                      ? <div className="flex items-center gap-3"><span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#087b80]"><CheckCircle2 className="h-4 w-4" aria-hidden="true" />Created</span><Link className="text-[13px] font-semibold text-[#007679] underline-offset-2 hover:underline" to={Routes.agency.clientDetails.replace(":clientId", savedId)}>Open client</Link></div>
                      : state
                        ? <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#335d61]" role="status">{state.phase === "working" && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}{state.phase === "waiting" ? "Waiting" : state.message || "Working"}</span>
                        : <div className="flex flex-wrap gap-2">
                          {(duplicate || result?.status === "failed") && <Button type="button" variant="outline" className="h-10" disabled={busy || classifying || !client.files.length} onClick={() => void createClients([client])} aria-label={`${result?.status === "failed" ? "Try again for" : "Create"} ${client.name}`}>{result?.status === "failed" ? "Try again" : "Create anyway"}</Button>}
                          {result?.status === "failed" && <Button type="button" variant="ghost" className="h-10" disabled={busy || classifying} onClick={() => startClient(client)} aria-label={`Set up ${client.name} in the form`}>Set up in form</Button>}
                        </div>}
                  </div>
                  {result?.status === "failed" && <p role="alert" className="mt-2 text-[12px] font-medium text-red-600 [overflow-wrap:anywhere]">{result.message}</p>}
                  {result?.status === "created" && <>
                    {result.documentError && <p className="mt-2 text-[12px] font-medium text-amber-800">{result.documentError}</p>}
                    {!!result.notes?.length && <details className="mt-2 text-[12px] text-[#4b6266]"><summary className="cursor-pointer font-medium text-amber-800">{result.notes.length === 1 ? "1 thing to check" : `${result.notes.length} things to check`}</summary>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5">{result.notes.map(note => <li key={note} className="[overflow-wrap:anywhere]">{note}</li>)}</ul>
                    </details>}
                  </>}
                  {client.files.length > 0 && !savedId && <ul className="mt-3 space-y-1.5">
                    {client.files.map(({ file, path, docKey, source, suggestedDocKey }) => <li key={path} className="flex items-start gap-2 text-[12px] leading-5">
                      <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087b80]" aria-hidden="true" />
                      <span className="min-w-0 flex-1 text-[#10141a] [overflow-wrap:anywhere]">{path}
                        {activeMode !== "sc" && !docKey && suggestedDocKey && <span className="block text-[11px] text-[#617579]">Maybe {docTitles[suggestedDocKey] ?? suggestedDocKey}?</span>}
                      </span>
                      {activeMode !== "sc" && source !== "name"
                        ? <span className="flex shrink-0 items-center gap-2 text-[#617579]">
                          {autofill.has(file) && "Read for details"}
                          <Select value={docKey ?? "none"} disabled={busy} onValueChange={value => chooseDocKey(client.id, path, value)}>
                            <SelectTrigger aria-label={`Document type for ${path}`} className="h-8 w-[200px] rounded-lg text-[12px]">
                              <SelectValue>{docKey ? docTitles[docKey] : "Not attached"}</SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Not attached</SelectItem>
                              {Object.entries(docTitles).map(([key, title]) => <SelectItem key={key} value={key}>{title}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </span>
                        : <span className="shrink-0 text-[#617579]">{[autofill.has(file) ? "Read for details" : "", docKey ? docTitles[docKey] ?? "" : activeMode === "sc" ? "Attached" : ""].filter(Boolean).join(" · ") || "Not attached"}</span>}
                    </li>)}
                  </ul>}
                  {client.skipped.length > 0 && <details className="mt-2 text-[12px] text-[#617579]"><summary className="cursor-pointer">Skipped files</summary>
                    <ul className="mt-1 space-y-1">{client.skipped.map(item => <li key={item.path} className="[overflow-wrap:anywhere]">{item.path}: {item.reason}</li>)}</ul>
                  </details>}
                </li>;
              })}
            </ul>
          </>}
          {error && <p role="alert" className="text-[12px] font-medium text-red-600">{error}</p>}
          {/* Always mounted (last, so space-y leaves the layout alone) so screen readers hear the check start and end, not every file. */}
          <p role="status" className="sr-only">{checkAnnouncement}</p>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}
