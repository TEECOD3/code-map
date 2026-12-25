import * as React from "react";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { AlertTriangleIcon, CheckIcon, LoaderIcon, LockIcon, UndoIcon } from "teecode-ui/icons";
import { SaveIcon } from "@/components/icons";
import { cn } from "@/utils/cn";
import { SaveConflictError } from "../../graph.errors";
import type { SourceFile } from "../../graph.types";
import { useSaveSource } from "../../usecases/useSaveSource";
import { draftStore } from "./drafts";
import { baseExtensions, codeLinks, languageFor, setRange } from "./editorExtensions";

type Status =
  | { type: "idle" }
  | { type: "saved" }
  | { type: "conflict"; disk: SourceFile }
  | { type: "error"; message: string };

const SAVE_KEY = /Mac|iPhone|iPad/.test(typeof navigator === "undefined" ? "" : navigator.platform)
  ? "⌘S"
  : "Ctrl+S";

const barButton =
  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-[12px] font-medium transition-colors disabled:opacity-50";

export interface SourceEditorProps {
  project: string;
  source: SourceFile;
  range?: { start: number; end: number };
  currentId?: string;
  targets: ReadonlyMap<string, string>;
  onPick: (id: string) => void;
}

export default function SourceEditor({
  project,
  source,
  range,
  currentId,
  targets,
  onPick,
}: SourceEditorProps) {
  const host = React.useRef<HTMLDivElement>(null);
  const view = React.useRef<EditorView | null>(null);
  const draft = React.useMemo(() => draftStore.get(project, source.file), [project, source.file]);
  const [base, setBase] = React.useState<SourceFile>(draft?.base ?? source);
  const [dirty, setDirty] = React.useState(Boolean(draft));
  const [status, setStatus] = React.useState<Status>({ type: "idle" });
  const save = useSaveSource(project);

  const baseRef = React.useRef(base);
  baseRef.current = base;
  const dirtyRef = React.useRef(dirty);
  dirtyRef.current = dirty;
  const compartments = React.useRef({ links: new Compartment(), readOnly: new Compartment() });
  const saveRef = React.useRef<(force?: boolean, against?: SourceFile) => void>(() => undefined);
  const scrolledFor = React.useRef<string | null>(null);
  const pickRef = React.useRef(onPick);
  pickRef.current = onPick;
  const pick = React.useCallback((id: string) => pickRef.current(id), []);

  const replaceDoc = (text: string) => {
    const editor = view.current;
    if (!editor || editor.state.doc.toString() === text) return;
    const anchor = Math.min(editor.state.selection.main.anchor, text.length);
    editor.dispatch({
      changes: { from: 0, to: editor.state.doc.length, insert: text },
      selection: { anchor },
    });
  };

  saveRef.current = (force = false, against = baseRef.current) => {
    const editor = view.current;
    if (!editor || save.isPending) return;
    if (!against.writable) {
      setStatus({ type: "error", message: against.readOnlyReason ?? "This file can't be saved from here." });
      return;
    }
    if (!force && !dirtyRef.current) return;
    const text = editor.state.doc.toString();
    save.mutate(
      { file: source.file, text, base: against, force },
      {
        onSuccess: (saved) => {
          const next = { ...against, text: saved.text, version: saved.version };
          setBase(next);
          baseRef.current = next;
          setDirty(view.current?.state.doc.toString() !== saved.text);
          setStatus({ type: "saved" });
        },
        onError: (error) =>
          setStatus(
            error instanceof SaveConflictError
              ? { type: "conflict", disk: error.disk }
              : {
                  type: "error",
                  message: error instanceof Error ? error.message : "Couldn't save the file.",
                },
          ),
      },
    );
  };

  React.useEffect(() => {
    if (!host.current) return;
    const { links, readOnly } = compartments.current;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: draft?.text ?? source.text,
        extensions: [
          baseExtensions(() => {
            saveRef.current();
            return true;
          }),
          languageFor(source.file),
          links.of(codeLinks({ targets, currentId, onPick: pick })),
          readOnly.of(EditorState.readOnly.of(!base.writable)),
          EditorView.updateListener.of((update) => {
            if (!update.docChanged) return;
            const changed = update.state.doc.toString() !== baseRef.current.text;
            setDirty(changed);
            if (changed) setStatus((current) => (current.type === "saved" ? { type: "idle" } : current));
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      const text = editor.state.doc.toString();
      if (text !== baseRef.current.text)
        draftStore.set(project, source.file, { text, base: baseRef.current });
      else draftStore.clear(project, source.file);
      editor.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    view.current?.dispatch({
      effects: compartments.current.links.reconfigure(codeLinks({ targets, currentId, onPick: pick })),
    });
  }, [targets, currentId, pick]);

  React.useEffect(() => {
    view.current?.dispatch({
      effects: compartments.current.readOnly.reconfigure(EditorState.readOnly.of(!base.writable)),
    });
  }, [base.writable]);

  React.useEffect(() => {
    const current = baseRef.current;
    if (
      source.text === current.text &&
      source.version === current.version &&
      source.writable === current.writable
    )
      return;
    const editorText = view.current?.state.doc.toString();
    if (editorText === source.text) {
      setBase(source);
      setDirty(false);
    } else if (!dirtyRef.current) {
      setBase(source);
      baseRef.current = source;
      replaceDoc(source.text);
    }
  }, [source]);

  React.useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    editor.dispatch({ effects: setRange.of(range ?? null) });
    const scrollFor = `${source.file}#${currentId ?? ""}`;
    if (scrolledFor.current === scrollFor) return;
    scrolledFor.current = scrollFor;
    if (!range || range.start > editor.state.doc.lines) return;
    const line = editor.state.doc.line(range.start);
    requestAnimationFrame(() =>
      editor.dispatch({
        effects: EditorView.scrollIntoView(line.from, { y: "start", yMargin: editor.dom.clientHeight / 4 }),
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range?.start, range?.end, currentId, source.file]);

  const revert = () => {
    replaceDoc(baseRef.current.text);
    setDirty(false);
    setStatus({ type: "idle" });
    draftStore.clear(project, source.file);
  };

  const loadDiskVersion = (disk: SourceFile) => {
    setBase(disk);
    baseRef.current = disk;
    replaceDoc(disk.text);
    setDirty(false);
    setStatus({ type: "idle" });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {status.type === "conflict" ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 border-b border-[var(--map-line)] bg-[var(--map-card-head)] px-4 py-2 text-[12px]"
        >
          <AlertTriangleIcon className="size-3.5 shrink-0 text-amber-500" />
          <span className="min-w-0 flex-1">This file changed on disk since you opened it.</span>
          <button
            type="button"
            onClick={() => loadDiskVersion(status.disk)}
            className={cn(barButton, "border border-[var(--map-line)] hover:bg-[var(--map-card)]")}
          >
            Load the disk version
          </button>
          <button
            type="button"
            onClick={() => saveRef.current(true, status.disk)}
            className={cn(barButton, "bg-[var(--map-ink)] text-[var(--map-card)] hover:opacity-90")}
          >
            Overwrite with mine
          </button>
        </div>
      ) : null}
      <div ref={host} className="code-view min-h-0 flex-1 overflow-hidden" />
      <footer className="flex min-h-9 items-center gap-2 border-t border-[var(--map-line)] px-3 py-1 text-[11.5px] text-[var(--map-muted)]">
        {!base.writable ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <LockIcon className="size-3 shrink-0" />
            <span className="truncate" title={base.readOnlyReason}>
              Read-only · {base.readOnlyReason}
            </span>
          </span>
        ) : status.type === "error" ? (
          <span className="flex min-w-0 items-center gap-1.5 text-red-500">
            <AlertTriangleIcon className="size-3 shrink-0" />
            <span className="truncate" title={status.message}>
              {status.message}
            </span>
          </span>
        ) : save.isPending ? (
          <span className="flex items-center gap-1.5">
            <LoaderIcon className="size-3 animate-spin" /> Saving…
          </span>
        ) : dirty ? (
          <span className="flex items-center gap-1.5 text-[var(--map-ink)]">
            <span className="size-1.5 rounded-full bg-amber-500" /> Unsaved changes
          </span>
        ) : status.type === "saved" ? (
          <span className="flex items-center gap-1.5">
            {save.isRefreshing ? (
              <LoaderIcon className="size-3 animate-spin" />
            ) : (
              <CheckIcon className="size-3 text-emerald-500" />
            )}
            {save.isRefreshing
              ? "Saved · updating the map…"
              : base.saveNote
                ? "Saved in this tab · map updated"
                : "Saved"}
          </span>
        ) : (
          <span className="truncate">
            Editable · {SAVE_KEY} saves{base.saveNote ? ` · ${base.saveNote}` : ""}
          </span>
        )}
        <span className="flex-1" />
        {base.writable && dirty ? (
          <>
            <button
              type="button"
              onClick={revert}
              disabled={save.isPending}
              className={cn(barButton, "hover:bg-[var(--map-card-head)] hover:text-[var(--map-ink)]")}
            >
              <UndoIcon className="size-3" /> Revert
            </button>
            <button
              type="button"
              onClick={() => saveRef.current()}
              disabled={save.isPending}
              title={`Save (${SAVE_KEY})`}
              className={cn(barButton, "bg-[var(--map-ink)] text-[var(--map-card)] hover:opacity-90")}
            >
              <SaveIcon className="size-3" /> Save
            </button>
          </>
        ) : null}
      </footer>
    </div>
  );
}
