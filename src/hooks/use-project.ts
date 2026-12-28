import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/crochet/types";
import { defaultProject } from "@/lib/crochet/defaults";
import { discardUnreadable as deleteUnreadable, loadProject, saveProject } from "@/lib/crochet/storage";

export type Updater = (fn: (p: Project) => Project) => void;

/** "error": the last save failed. "blocked": the stored work could not be read, so nothing is saved. */
export type SaveStatus = "idle" | "saving" | "saved" | "error" | "blocked";

export function useProject() {
  const [project, setProject] = useState<Project>(defaultProject);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<SaveStatus>("idle");
  const [unreadable, setUnreadable] = useState<unknown[]>([]);
  const latest = useRef(project); latest.current=project;
  const persisted = useRef(project); // the last state known to be in the browser; anything else is unsaved
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writable = loaded && saved !== "blocked";

  useEffect(() => {
    let cancelled=false;
    loadProject().then((work) => {
      if(cancelled)return;
      const p=work.project;
      setUnreadable(work.unreadable);
      if (p) {
        // Apply the new default once to existing local sessions, preserving later explicit choices.
        const migrate=localStorage.getItem("punto-palette-default-v2")!=="done"&&p.compile.autoPalette;
        const next={ ...defaultProject(), ...p, compile: {...p.compile,autoPalette:migrate?false:p.compile.autoPalette} };
        if(!migrate){persisted.current=next;setSaved("saved");}
        setProject(next);
      }
      localStorage.setItem("punto-palette-default-v2","done");
      setLoaded(true);
    }).catch(() => {
      // Something may be stored that we could not read: saving now could overwrite it.
      if(cancelled)return;
      setSaved("blocked");
      setLoaded(true);
    });
    return () => { cancelled=true; };
  }, []);

  const persist = useCallback(async (p: Project) => {
    try {
      await saveProject(p);
      persisted.current=p;
      if(latest.current===p)setSaved("saved");
    } catch {
      if(latest.current===p)setSaved("error");
    }
  }, []);

  useEffect(() => {
    if (!writable||project===persisted.current) return;
    setSaved("saving");
    timer.current = setTimeout(() => void persist(project), 600);
    return () => { if(timer.current) clearTimeout(timer.current); };
  }, [project, writable, persist]);

  useEffect(()=>{
    if(!writable)return;
    // Only unsaved work: an idle tab must not overwrite what another tab saved later.
    const flush=()=>{if(timer.current)clearTimeout(timer.current);if(latest.current!==persisted.current)void persist(latest.current);};
    const hidden=()=>{if(document.visibilityState==="hidden")flush();};
    window.addEventListener("pagehide",flush);document.addEventListener("visibilitychange",hidden);
    return()=>{window.removeEventListener("pagehide",flush);document.removeEventListener("visibilitychange",hidden);};
  },[writable,persist]);

  const discardUnreadable = useCallback(async () => { await deleteUnreadable(); setUnreadable([]); }, []);
  const update: Updater = useCallback((fn) => setProject((p) => fn(p)), []);
  return { project, update, replace: setProject, loaded, saved, unreadable, discardUnreadable };
}
