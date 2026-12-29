import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/crochet/types";
import { defaultProject, emptyProject, uid } from "@/lib/crochet/defaults";
import { discardUnreadable as deleteUnreadable, loadProject, openProject, saveProject } from "@/lib/crochet/storage";
import { keepUnsaved } from "@/lib/crochet/unsaved";

const PALETTE_DEFAULT = "punto-palette-default-v2";
/** For a project stored from outside this page: opening it must not change how its colors are chosen. */
export function keepPaletteChoice() {
  try { localStorage.setItem(PALETTE_DEFAULT, "done"); } catch { /* blocked */ }
}

export type Updater = (fn: (p: Project) => Project) => void;

/** "error": the last save failed. "blocked": the stored work could not be read, so nothing is saved. */
export type SaveStatus = "idle" | "saving" | "saved" | "error" | "blocked";

/** The project on screen and the name it is stored under. */
interface Doc { id: string; project: Project }

const complete = (p: Project): Project => ({ ...defaultProject(), ...p });

export function useProject() {
  const [doc, setDoc] = useState<Doc>(() => ({ id: uid(), project: emptyProject() }));
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<SaveStatus>("idle");
  const [unreadable, setUnreadable] = useState<unknown[]>([]);
  const latest = useRef(doc); latest.current=doc;
  const persisted = useRef(doc); // the last state known to be in the browser; anything else is unsaved
  const blank = useRef(doc).current; // what is there before the user starts, opens or creates anything
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaving = useRef(() => {});
  const writable = loaded && saved !== "blocked";

  useEffect(() => {
    let cancelled=false;
    loadProject().then((work) => {
      if(cancelled)return;
      const p=work.project;
      setUnreadable(work.unreadable);
      if (p && work.id) {
        // Apply the new default once to existing local sessions, preserving later explicit choices.
        const migrate=localStorage.getItem(PALETTE_DEFAULT)!=="done"&&p.compile.autoPalette;
        const next={ id: work.id, project: complete({...p,compile:{...p.compile,autoPalette:migrate?false:p.compile.autoPalette}}) };
        if(!migrate){persisted.current=next;setSaved("saved");}
        setDoc(next);
      }
      localStorage.setItem(PALETTE_DEFAULT,"done");
      setLoaded(true);
    }).catch(() => {
      // Something may be stored that we could not read: saving now could overwrite it.
      if(cancelled)return;
      setSaved("blocked");
      setLoaded(true);
    });
    return () => { cancelled=true; };
  }, []);

  /** Each project is saved under its own id, so a save that ends after switching cannot land on another one. */
  const persist = useCallback(async (d: Doc) => {
    try {
      await saveProject(d.id, d.project);
      if(latest.current.id===d.id)persisted.current=d;
      if(latest.current===d)setSaved("saved");
      return true;
    } catch {
      if(latest.current===d)setSaved("error");
      return false;
    }
  }, []);

  useEffect(() => {
    if (!writable||doc===persisted.current) return;
    setSaved("saving");
    timer.current = setTimeout(() => void persist(doc), 600);
    return () => { if(timer.current) clearTimeout(timer.current); };
  }, [doc, writable, persist]);

  /** Saves now whatever is pending. False when there is work that could not be saved. */
  const flush = useCallback(async () => {
    if(latest.current===persisted.current)return true;
    if(!writable)return false;
    if(timer.current)clearTimeout(timer.current);
    return persist(latest.current);
  }, [writable, persist]);

  useEffect(()=>{
    if(!writable)return;
    // Only unsaved work: an idle tab must not overwrite what another tab saved later.
    const keep=()=>{
      const was=persisted.current, now=latest.current;
      // A project never stored has nothing to add this to.
      return now===was||(now.id===was.id&&was!==blank&&keepUnsaved(now.id,was.project,now.project));
    };
    // The save may not finish if the page is closing.
    const leave=()=>{keep();void flush();};
    const hidden=()=>{if(document.visibilityState==="hidden")leave();};
    // Coming back loads what was kept: a save still running then could end after that load and be missed.
    leaving.current=()=>{if(!keep())void flush();};
    window.addEventListener("pagehide",leave);document.addEventListener("visibilitychange",hidden);
    return()=>{window.removeEventListener("pagehide",leave);document.removeEventListener("visibilitychange",hidden);};
  },[writable,flush,blank]);
  // Going to another section closes this one without a pagehide.
  useEffect(()=>()=>leaving.current(),[]);

  const discardUnreadable = useCallback(async () => { await deleteUnreadable(); setUnreadable([]); }, []);
  const show = useCallback((next: Doc, stored = true) => {
    void flush(); // what was typed while the other project was opening
    latest.current=next;
    if(stored)persisted.current=next;
    setDoc(next);
  }, [flush]);

  /** Adds a project and opens it. Rejects, staying in the current one, when it cannot be stored. */
  const create = useCallback(async (p: Project) => {
    const next={ id: uid(), project: complete(p) };
    if(saved!=="blocked")await saveProject(next.id, next.project, true);
    show(next,saved!=="blocked");
    if(saved!=="blocked")setSaved("saved");
  }, [saved, show]);

  /** False when the project is gone or could not be read; the current one stays open. */
  const open = useCallback(async (id: string) => {
    const work=await openProject(id);
    setUnreadable(work.unreadable);
    if(!work.project)return false;
    show({ id, project: complete(work.project) });
    setSaved("saved");
    return true;
  }, [show]);

  const { id, project } = doc;
  const choosing = loaded && doc === blank;
  // Bound to this project: an image or a pattern that finishes after switching must not change another one.
  const update: Updater = useCallback((fn) => setDoc((d) => {
    if(d.id!==id)return d;
    const next=fn(d.project);
    return next===d.project?d:{ id, project: next };
  }), [id]);
  return { id, project, update, create, open, flush, loaded, choosing, saved, unreadable, discardUnreadable };
}
