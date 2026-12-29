import { listFabrics } from "./fabric/storage";
import { listProjects } from "./storage";

export type Work = {
  mode: "image" | "fabric";
  id: string;
  name: string;
  updated: number;
  percent?: number;
  started?: boolean;
  step?: string;
  thumb?: string;
  /** A new project nothing was done to: listed, but not a work to go on with. */
  untouched?: boolean;
};

/** The fields both summaries share. A damaged entry makes it throw, so its whole list counts as unreadable. */
function toWork(
  mode: Work["mode"],
  { id, name, updated, percent, started, step, thumb, untouched }: Omit<Work, "mode">,
): Work {
  return {
    mode,
    id,
    name,
    updated,
    ...(percent !== undefined && { percent }),
    ...(started !== undefined && { started }),
    ...(step !== undefined && { step }),
    ...(thumb !== undefined && { thumb }),
    ...(untouched && { untouched }),
  };
}

/** The saved works of both modes, latest change first. `blocked` tells that neither list can be read. */
export async function listWorks(): Promise<{
  works: Work[];
  unreadable: Work["mode"][];
  blocked: boolean;
}> {
  const modes = ["image", "fabric"] as const;
  const lists = await Promise.allSettled([
    listProjects().then((items) => items.map((item) => toWork("image", item))),
    listFabrics().then((items) => items.map((item) => toWork("fabric", item))),
  ]);
  const works = lists.flatMap((list) => (list.status === "fulfilled" ? list.value : []));
  const failed = modes.filter((_, i) => lists[i]?.status === "rejected");
  const blocked = failed.length === modes.length;
  return {
    works: works.sort((a, b) => b.updated - a.updated),
    unreadable: blocked ? [] : failed,
    blocked,
  };
}

/** The work changed last, to go on knitting it. */
export function continueWork(works: Work[]): Work | null {
  return works.reduce<Work | null>(
    (latest, work) =>
      work.untouched || (latest && latest.updated >= work.updated) ? latest : work,
    null,
  );
}
