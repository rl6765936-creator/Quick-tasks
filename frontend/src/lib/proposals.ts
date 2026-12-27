// מצב ההצעות של ה-AI. מקור האמת הוא השרת; כאן רק מציגים ושולחים החלטות.
import { useCallback, useEffect, useState } from "react";
import { api, type Proposal, type ProposalView } from "./api";

export interface ProposalStore {
  all: Proposal[]; // מהחדשה לישנה
  byId: (id: string) => Proposal | undefined;
  merge: (ps: Proposal[]) => void;
  approve: (p: Proposal, edits?: ProposalView, confirmDelete?: boolean) => Promise<string | null>;
  reject: (p: Proposal, reason: string) => Promise<string | null>;
  undo: (p: Proposal) => Promise<string | null>;
}

/** onBoardChange נקרא אחרי כל החלטה, כדי שהלוח יתעדכן. ההחלטות מחזירות הודעת שגיאה, או null אם הצליחו. */
export function useProposals(onBoardChange: () => Promise<void>): ProposalStore {
  const [all, setAll] = useState<Proposal[]>([]);
  const refresh = useCallback(async () => { try { setAll(await api.proposals()); } catch { /* שגיאת חיבור מוצגת כבר בלוח */ } }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const run = async (fn: () => Promise<unknown>) => {
    let message: string | null = null;
    try { await fn(); } catch (e) { message = e instanceof Error ? e.message : String(e); }
    await Promise.all([refresh(), onBoardChange()]); // גם אחרי כישלון: ייתכן שפג תוקף ההצעה
    return message;
  };
  return {
    all,
    byId: (id) => all.find((p) => p.id === id),
    merge: (ps) => { setAll((cur) => [...[...ps].reverse(), ...cur.filter((c) => !ps.some((p) => p.id === c.id))]); void refresh(); },
    approve: (p, edits, confirmDelete) => run(() => api.approve(p.id, edits, confirmDelete)),
    reject: (p, reason) => run(() => api.reject(p.id, reason)),
    undo: (p) => run(() => api.undo(p.id)),
  };
}
