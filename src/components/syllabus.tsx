"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, Link2, NotebookPen, Pencil, Play, Plus, Search, Trash2, X } from "lucide-react";
import {
  addChapter,
  addResource,
  addSection,
  addTopic,
  deleteChapter,
  deleteResource,
  deleteSection,
  deleteTopic,
  moveTopic,
  renameChapter,
  renameSection,
  renameTopic,
  saveNotes,
  toggleTopic,
} from "@/app/actions";
import { Bar } from "@/components/ui";
import { shortInterval } from "@/lib/dates";
import { isDue, LEECH_LAPSES } from "@/lib/srs";
import type { Chapter, Resource, Section, Syllabus, Topic } from "@/lib/types";

type Filter = "all" | "todo" | "done";

const DAY_MS = 86_400_000;

export function SyllabusView({ initial, now }: { initial: Syllabus; now: string }) {
  const [chapters, setChapters] = useState<Chapter[]>(initial.chapters);
  const [sections, setSections] = useState<Section[]>(initial.sections);
  const [topics, setTopics] = useState<Topic[]>(initial.topics);
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const nowDate = useMemo(() => new Date(now), [now]);

  // Open the first chapter that still has something to study.
  const [open, setOpen] = useState<Set<string>>(() => {
    const first = initial.chapters.find((c) => initial.topics.some((t) => t.chapterId === c.id && !t.done)) ?? initial.chapters[0];
    return new Set(first ? [first.id] : []);
  });

  useEffect(() => {
    // Arriving from a roadmap link: open and scroll to that chapter.
    const id = window.location.hash.slice(1);
    if (!id || !initial.chapters.some((c) => c.id === id)) return;
    const frame = requestAnimationFrame(() => {
      setOpen((prev) => new Set(prev).add(id));
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
    });
    return () => cancelAnimationFrame(frame);
  }, [initial.chapters]);

  /** Run a save; if it fails, say so and reload the real state. */
  async function save<T>(work: Promise<T>): Promise<T | undefined> {
    try {
      setError(null);
      return await work;
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "That didn't save.");
      return undefined;
    }
  }

  const patchTopic = (id: string, patch: Partial<Topic>) => setTopics((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));

  async function onToggle(topic: Topic) {
    const done = !topic.done;
    patchTopic(topic.id, { done });
    const saved = await save(toggleTopic(topic.id, done));
    if (saved) patchTopic(topic.id, saved);
    else patchTopic(topic.id, { done: topic.done });
  }

  async function onAddTopic(sectionId: string, title: string) {
    const created = await save(addTopic(sectionId, title));
    if (created) setTopics((prev) => [...prev, created]);
    return !!created;
  }

  function onMoveTopic(topic: Topic, direction: -1 | 1) {
    setTopics((prev) => {
      const siblings = prev.filter((t) => t.sectionId === topic.sectionId).sort((a, b) => a.order - b.order);
      const from = siblings.findIndex((t) => t.id === topic.id);
      const to = from + direction;
      if (to < 0 || to >= siblings.length) return prev;
      [siblings[from], siblings[to]] = [siblings[to], siblings[from]];
      const order = new Map(siblings.map((t, i) => [t.id, i]));
      return prev.map((t) => (order.has(t.id) ? { ...t, order: order.get(t.id)! } : t));
    });
    void save(moveTopic(topic.id, direction));
  }

  function onDeleteTopic(topic: Topic) {
    if (topic.done && !window.confirm(`Delete "${topic.title}"? Its quiz history goes with it.`)) return;
    setTopics((prev) => prev.filter((t) => t.id !== topic.id));
    void save(deleteTopic(topic.id));
  }

  function onDeleteSection(section: Section) {
    const count = topics.filter((t) => t.sectionId === section.id).length;
    if (!window.confirm(`Delete "${section.title}" and its ${count} topics?`)) return;
    setSections((prev) => prev.filter((s) => s.id !== section.id));
    setTopics((prev) => prev.filter((t) => t.sectionId !== section.id));
    void save(deleteSection(section.id));
  }

  function onDeleteChapter(chapter: Chapter) {
    const count = topics.filter((t) => t.chapterId === chapter.id).length;
    if (!window.confirm(`Delete "${chapter.title}" and its ${count} topics?`)) return;
    setChapters((prev) => prev.filter((c) => c.id !== chapter.id));
    setSections((prev) => prev.filter((s) => s.chapterId !== chapter.id));
    setTopics((prev) => prev.filter((t) => t.chapterId !== chapter.id));
    void save(deleteChapter(chapter.id));
  }

  async function onAddSection(chapterId: string, title: string) {
    const created = await save(addSection(chapterId, title));
    if (created) setSections((prev) => [...prev, created]);
    return !!created;
  }

  async function onAddChapter(title: string) {
    const created = await save(addChapter(title));
    if (created) {
      setChapters((prev) => [...prev, created]);
      setOpen((prev) => new Set(prev).add(created.id));
    }
    return !!created;
  }

  async function onAddResource(sectionId: string, url: string, title: string) {
    const created = await save(addResource(sectionId, url, title));
    if (created) setSections((prev) => prev.map((s) => (s.id === sectionId ? { ...s, resources: [...s.resources, created] } : s)));
    return !!created;
  }

  function onDeleteResource(sectionId: string, resourceId: string) {
    setSections((prev) => prev.map((s) => (s.id === sectionId ? { ...s, resources: s.resources.filter((r) => r.id !== resourceId) } : s)));
    void save(deleteResource(sectionId, resourceId));
  }

  const q = query.trim().toLowerCase();
  const visible = (t: Topic) =>
    (filter === "all" || (filter === "done") === t.done) && (!q || t.title.toLowerCase().includes(q));
  const narrowing = filter !== "all" || q !== "";

  const done = topics.filter((t) => t.done).length;

  return (
    <div className="rise">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-semibold">Syllabus</h1>
          <p className="mt-1 text-muted">
            {done} of {topics.length} topics studied
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing((e) => !e)}
          aria-pressed={editing}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${
            editing ? "border-iris bg-iris text-white" : "border-line bg-surface hover:border-iris hover:text-iris"
          }`}
        >
          {editing ? <Check className="size-4" /> : <Pencil className="size-4" />}
          {editing ? "Finish editing" : "Edit syllabus"}
        </button>
      </header>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <label className="relative min-w-[200px] flex-1">
          <span className="sr-only">Search topics</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search topics"
            className="w-full rounded-xl border border-line bg-surface py-2.5 pl-9 pr-3 text-[15px] placeholder:text-muted/70"
          />
        </label>
        <div role="group" aria-label="Show" className="flex rounded-xl border border-line bg-surface p-1 text-sm font-medium">
          {(
            [
              ["all", "All"],
              ["todo", "To study"],
              ["done", "Studied"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => setFilter(value)}
              className={`rounded-lg px-3 py-1.5 ${filter === value ? "bg-iris-soft text-iris-deep" : "text-muted hover:text-ink"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-rose-soft px-4 py-3 text-sm text-rose">
          <span>{error} Reload the page to see what was saved.</span>
          <button type="button" onClick={() => window.location.reload()} className="font-semibold underline">
            Reload
          </button>
        </p>
      ) : null}

      <div className="mt-6 space-y-3">
        {[...chapters]
          .sort((a, b) => a.order - b.order)
          .map((chapter) => {
            const own = topics.filter((t) => t.chapterId === chapter.id);
            const shown = own.filter(visible);
            if (narrowing && shown.length === 0) return null;
            const isOpen = narrowing || open.has(chapter.id);
            const ownDone = own.filter((t) => t.done).length;
            return (
              <section key={chapter.id} id={chapter.id} className="scroll-mt-4 rounded-2xl border border-line bg-surface">
                <div className="flex items-center gap-2 p-4 sm:px-6">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() =>
                      setOpen((prev) => {
                        const next = new Set(prev);
                        if (next.has(chapter.id)) next.delete(chapter.id);
                        else next.add(chapter.id);
                        return next;
                      })
                    }
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <ChevronDown className={`size-5 shrink-0 text-muted transition-transform ${isOpen ? "" : "-rotate-90"}`} />
                    <span className="min-w-0 flex-1">
                      {editing ? null : <span className="block font-display text-lg font-semibold leading-snug">{chapter.title}</span>}
                      {editing ? <span className="sr-only">{chapter.title}</span> : null}
                    </span>
                  </button>
                  {editing ? (
                    <>
                      <InlineTitle
                        value={chapter.title}
                        label="Chapter name"
                        className="min-w-0 flex-[100] font-display text-lg font-semibold"
                        onSave={(title) => {
                          setChapters((prev) => prev.map((c) => (c.id === chapter.id ? { ...c, title } : c)));
                          void save(renameChapter(chapter.id, title));
                        }}
                      />
                      <IconButton label={`Delete chapter ${chapter.title}`} danger onClick={() => onDeleteChapter(chapter)}>
                        <Trash2 className="size-4" />
                      </IconButton>
                    </>
                  ) : (
                    <span className="tabular shrink-0 text-sm text-muted">
                      {ownDone}/{own.length}
                    </span>
                  )}
                </div>
                <Bar value={own.length ? (ownDone / own.length) * 100 : 0} className="mx-4 sm:mx-6" />

                {isOpen ? (
                  <div className="space-y-7 px-4 pb-5 pt-5 sm:px-6">
                    {sections
                      .filter((s) => s.chapterId === chapter.id)
                      .sort((a, b) => a.order - b.order)
                      .map((section) => {
                        const sectionTopics = own.filter((t) => t.sectionId === section.id).sort((a, b) => a.order - b.order);
                        const rows = sectionTopics.filter(visible);
                        if (narrowing && rows.length === 0) return null;
                        return (
                          <div key={section.id}>
                            <div className="flex items-center gap-2">
                              {editing ? (
                                <>
                                  <InlineTitle
                                    value={section.title}
                                    label="Section name"
                                    className="min-w-0 flex-1 font-semibold"
                                    onSave={(title) => {
                                      setSections((prev) => prev.map((s) => (s.id === section.id ? { ...s, title } : s)));
                                      void save(renameSection(section.id, title));
                                    }}
                                  />
                                  <IconButton label={`Delete section ${section.title}`} danger onClick={() => onDeleteSection(section)}>
                                    <Trash2 className="size-4" />
                                  </IconButton>
                                </>
                              ) : (
                                <>
                                  <h3 className="font-sans text-[15px] font-semibold tracking-normal">{section.title}</h3>
                                  <span className="tabular text-[13px] text-muted">
                                    {sectionTopics.filter((t) => t.done).length}/{sectionTopics.length}
                                  </span>
                                </>
                              )}
                            </div>

                            <Resources
                              resources={section.resources}
                              onAdd={(url, title) => onAddResource(section.id, url, title)}
                              onDelete={(id) => onDeleteResource(section.id, id)}
                            />

                            <ul className="mt-2">
                              {rows.map((topic, i) => (
                                <TopicRow
                                  key={topic.id}
                                  topic={topic}
                                  now={nowDate}
                                  editing={editing}
                                  canMoveUp={i > 0}
                                  canMoveDown={i < rows.length - 1}
                                  reorderable={!narrowing}
                                  onToggle={() => onToggle(topic)}
                                  onRename={(title) => {
                                    patchTopic(topic.id, { title });
                                    void save(renameTopic(topic.id, title));
                                  }}
                                  onNotes={(notes) => {
                                    patchTopic(topic.id, { notes });
                                    return save(saveNotes(topic.id, notes)).then(() => undefined);
                                  }}
                                  onMove={(d) => onMoveTopic(topic, d)}
                                  onDelete={() => onDeleteTopic(topic)}
                                />
                              ))}
                            </ul>
                            {narrowing ? null : <AddRow placeholder="Add a topic to this section" onAdd={(title) => onAddTopic(section.id, title)} />}
                          </div>
                        );
                      })}
                    {editing && !narrowing ? (
                      <AddRow placeholder="Add a section to this chapter" onAdd={(title) => onAddSection(chapter.id, title)} strong />
                    ) : null}
                  </div>
                ) : (
                  <div className="h-4" />
                )}
              </section>
            );
          })}

        {narrowing && topics.filter(visible).length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-muted">
            No topics match. Clear the search or switch the filter to All.
          </p>
        ) : null}

        {editing && !narrowing ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface/60 p-4 sm:px-6">
            <AddRow placeholder="Add a chapter" onAdd={onAddChapter} strong />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function IconButton({ label, danger, className = "", ...props }: React.ComponentProps<"button"> & { label: string; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors disabled:opacity-30 ${
        danger ? "hover:bg-rose-soft hover:text-rose" : "hover:bg-iris-soft hover:text-iris-deep"
      } ${className}`}
    />
  );
}

/** A title that saves when you leave the field or press Enter. */
function InlineTitle({ value, label, className = "", onSave }: { value: string; label: string; className?: string; onSave: (title: string) => void }) {
  const [draft, setDraft] = useState(value);
  function commit() {
    const next = draft.trim();
    if (!next) setDraft(value);
    else if (next !== value) onSave(next);
  }
  return (
    <input
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setDraft(value);
          e.currentTarget.blur();
        }
      }}
      className={`rounded-lg border border-line bg-paper/60 px-2.5 py-1.5 focus:border-iris focus:bg-surface ${className}`}
    />
  );
}

function AddRow({ placeholder, onAdd, strong }: { placeholder: string; onAdd: (title: string) => Promise<boolean>; strong?: boolean }) {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = title.trim();
    if (!value || busy) return;
    setBusy(true);
    if (await onAdd(value)) setTitle("");
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="mt-1 flex items-center gap-3 py-1.5">
      <span className={`grid size-[22px] shrink-0 place-items-center rounded-[7px] border-[1.5px] border-dashed ${strong ? "border-iris text-iris" : "border-muted/40 text-muted"}`}>
        <Plus className="size-3.5" />
      </span>
      <input
        aria-label={placeholder}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent py-1 text-[15px] placeholder:text-muted/70 focus:outline-none"
      />
      {title.trim() ? (
        <button type="submit" disabled={busy} className="rounded-lg bg-iris px-3 py-1.5 text-sm font-semibold text-white hover:bg-iris-deep disabled:opacity-50">
          {busy ? "Adding…" : "Add"}
        </button>
      ) : null}
    </form>
  );
}

function memoryChip(topic: Topic, now: Date) {
  if (!topic.srs) return null;
  if (topic.srs.lapses >= LEECH_LAPSES) return { text: "Study again", tone: "bg-rose-soft text-rose" };
  if (isDue(topic.srs, now)) return { text: "Quiz due", tone: "bg-marigold-soft text-[#8a5a00]" };
  const days = Math.max(1, Math.round((new Date(topic.srs.due).getTime() - now.getTime()) / DAY_MS));
  return { text: `Quiz in ${shortInterval(days)}`, tone: "bg-paper text-muted" };
}

function TopicRow({
  topic,
  now,
  editing,
  canMoveUp,
  canMoveDown,
  reorderable,
  onToggle,
  onRename,
  onNotes,
  onMove,
  onDelete,
}: {
  topic: Topic;
  now: Date;
  editing: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  reorderable: boolean;
  onToggle: () => void;
  onRename: (title: string) => void;
  onNotes: (notes: string) => Promise<void>;
  onMove: (direction: -1 | 1) => void;
  onDelete: () => void;
}) {
  const [notesOpen, setNotesOpen] = useState(false);
  const [draft, setDraft] = useState(topic.notes);
  const [saved, setSaved] = useState(false);
  const chip = memoryChip(topic, now);

  return (
    <li className="border-b border-line/70 last:border-0">
      <div className="flex items-start gap-3 py-2.5">
        <button
          type="button"
          role="checkbox"
          aria-checked={topic.done}
          aria-label={`${topic.title}: ${topic.done ? "studied" : "not studied"}`}
          onClick={onToggle}
          className={`mt-0.5 grid size-[22px] shrink-0 place-items-center rounded-[7px] border-[1.5px] transition-colors ${
            topic.done ? "border-iris bg-iris text-white" : "border-muted/50 bg-surface hover:border-iris"
          }`}
        >
          {topic.done ? <Check className="size-3.5" strokeWidth={3} /> : null}
        </button>

        {editing ? (
          <InlineTitle value={topic.title} label="Topic name" className="min-w-0 flex-1 text-[15px]" onSave={onRename} />
        ) : (
          <p className={`min-w-0 flex-1 leading-snug ${topic.done ? "text-muted" : ""}`}>{topic.title}</p>
        )}

        <div className="flex shrink-0 items-center gap-0.5">
          {!editing && chip ? <span className={`mr-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${chip.tone}`}>{chip.text}</span> : null}
          {editing ? (
            <>
              {reorderable ? (
                <>
                  <IconButton label="Move up" disabled={!canMoveUp} onClick={() => onMove(-1)}>
                    <ArrowUp className="size-4" />
                  </IconButton>
                  <IconButton label="Move down" disabled={!canMoveDown} onClick={() => onMove(1)}>
                    <ArrowDown className="size-4" />
                  </IconButton>
                </>
              ) : null}
              <IconButton label={`Delete ${topic.title}`} danger onClick={onDelete}>
                <Trash2 className="size-4" />
              </IconButton>
            </>
          ) : (
            <IconButton
              label={topic.notes ? "Open notes" : "Add notes"}
              aria-expanded={notesOpen}
              onClick={() => setNotesOpen((o) => !o)}
              className={topic.notes ? "text-iris" : ""}
            >
              <NotebookPen className="size-4" />
            </IconButton>
          )}
        </div>
      </div>

      {notesOpen && !editing ? (
        <div className="pb-3 pl-[34px]">
          <textarea
            aria-label={`Notes for ${topic.title}`}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setSaved(false);
            }}
            onBlur={async () => {
              if (draft === topic.notes) return;
              await onNotes(draft);
              setSaved(true);
            }}
            rows={4}
            placeholder="What you'd want to remember about this topic. Shown as the answer when you're quizzed on it."
            className="w-full rounded-xl border border-line bg-paper/50 px-3 py-2.5 text-[15px] leading-relaxed placeholder:text-muted/70 focus:border-iris focus:bg-surface"
          />
          <p className="mt-1 h-4 text-xs text-muted">{saved ? "Notes saved" : "Saves when you click away"}</p>
        </div>
      ) : null}
    </li>
  );
}

function isVideo(url: string) {
  return /(^|\.)(youtube\.com|youtu\.be|vimeo\.com)$/.test(new URL(url).hostname);
}

function Resources({
  resources,
  onAdd,
  onDelete,
}: {
  resources: Resource[];
  onAdd: (url: string, title: string) => Promise<boolean>;
  onDelete: (id: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!url.trim() || busy) return;
    setBusy(true);
    if (await onAdd(url, title)) {
      setUrl("");
      setTitle("");
      setAdding(false);
    }
    setBusy(false);
  }

  return (
    <div className="mt-2">
      <div className="flex flex-wrap items-center gap-2">
        {resources.map((r) => (
          <span key={r.id} className="inline-flex max-w-full items-center rounded-full border border-line bg-paper/60 text-[13px]">
            <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-1.5 py-1 pl-2.5 pr-1 font-medium hover:text-iris">
              {isVideo(r.url) ? <Play className="size-3.5 shrink-0 fill-current text-rose" /> : <Link2 className="size-3.5 shrink-0 text-muted" />}
              <span className="truncate">{r.title}</span>
            </a>
            <button
              type="button"
              aria-label={`Remove ${r.title}`}
              onClick={() => onDelete(r.id)}
              className="mr-1 grid size-5 place-items-center rounded-full text-muted hover:bg-rose-soft hover:text-rose"
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        {adding ? null : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-muted/40 px-2.5 py-1 text-[13px] font-medium text-muted hover:border-iris hover:text-iris"
          >
            <Plus className="size-3.5" />
            {resources.length ? "Add link" : "Add a resource link"}
          </button>
        )}
      </div>
      {adding ? (
        <form onSubmit={submit} className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-paper/60 p-2">
          <input
            autoFocus
            aria-label="Link"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Paste a YouTube or website link"
            className="min-w-[200px] flex-[2] rounded-lg border border-line bg-surface px-3 py-2 text-sm"
          />
          <input
            aria-label="Name for this link"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Name (optional)"
            className="min-w-[140px] flex-1 rounded-lg border border-line bg-surface px-3 py-2 text-sm"
          />
          <button type="submit" disabled={busy || !url.trim()} className="rounded-lg bg-iris px-3 py-2 text-sm font-semibold text-white hover:bg-iris-deep disabled:opacity-50">
            {busy ? "Saving…" : "Save link"}
          </button>
          <button type="button" onClick={() => setAdding(false)} className="rounded-lg px-2 py-2 text-sm font-medium text-muted hover:text-ink">
            Cancel
          </button>
        </form>
      ) : null}
    </div>
  );
}
