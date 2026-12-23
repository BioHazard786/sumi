import { useSyncExternalStore } from "react";

/** Progress of a long download (offline copy, PDF). Lives outside React, so it survives leaving the page. */
export type Job = { done: number; total: number };

const jobs = new Map<string, Job>();
const running = new Map<string, Promise<void>>();
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

/** Runs `work` at most once per key at a time: a second call joins the first. */
export function runJob(
  key: string,
  work: (progress: (done: number, total: number) => void) => Promise<void>,
) {
  let p = running.get(key);
  if (!p) {
    jobs.set(key, { done: 0, total: 0 });
    emit();
    p = work((done, total) => {
      jobs.set(key, { done, total });
      emit();
    }).finally(() => {
      running.delete(key);
      jobs.delete(key);
      emit();
    });
    running.set(key, p);
  }
  return p;
}

const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

export const useJob = (key: string) =>
  useSyncExternalStore(
    subscribe,
    () => jobs.get(key),
    () => undefined,
  );
