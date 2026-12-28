import { useCallback, useEffect, useRef, useState } from "react";
import type { Project } from "@/lib/crochet/types";
import { defaultProject } from "@/lib/crochet/defaults";
import { loadProject, saveProject } from "@/lib/crochet/storage";

export type Updater = (fn: (p: Project) => Project) => void;

export function useProject() {
  const [project, setProject] = useState<Project>(defaultProject);
  const [loaded, setLoaded] = useState(false);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  const latest = useRef(project); latest.current=project;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    loadProject().then((p) => {
      // Apply the new default once to existing local sessions, preserving later explicit choices.
      const migrate=localStorage.getItem("punto-palette-default-v2")!=="done";
      if (p) setProject({ ...defaultProject(), ...p, compile: {...p.compile,autoPalette:migrate?false:p.compile.autoPalette} });
      localStorage.setItem("punto-palette-default-v2","done");
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (!loaded) return;
    setSaved("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => saveProject(project).then(() => setSaved("saved")).catch(() => setSaved("idle")), 600);
    return () => { if(timer.current) clearTimeout(timer.current); };
  }, [project, loaded]);

  useEffect(()=>{
    if(!loaded)return;
    const flush=()=>{if(timer.current)clearTimeout(timer.current);void saveProject(latest.current);};
    const hidden=()=>{if(document.visibilityState==="hidden")flush();};
    window.addEventListener("pagehide",flush);document.addEventListener("visibilitychange",hidden);
    return()=>{window.removeEventListener("pagehide",flush);document.removeEventListener("visibilitychange",hidden);};
  },[loaded]);

  const update: Updater = useCallback((fn) => setProject((p) => fn(p)), []);
  return { project, update, replace: setProject, loaded, saved };
}
