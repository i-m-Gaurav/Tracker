import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const SESSION_COOKIE = "tracker_session";

/** The passcode gate is on only when APP_PASSCODE is set. */
export const passcodeEnabled = () => !!process.env.APP_PASSCODE;

export function sessionToken(passcode: string) {
  return createHash("sha256").update(`tracker:${passcode}`).digest("hex");
}

export function passcodeMatches(candidate: string) {
  const expected = Buffer.from(sessionToken(process.env.APP_PASSCODE ?? ""));
  const given = Buffer.from(sessionToken(candidate));
  return timingSafeEqual(expected, given);
}

export async function isAuthed() {
  const store = await cookies();
  if (!passcodeEnabled()) return true;
  return store.get(SESSION_COOKIE)?.value === sessionToken(process.env.APP_PASSCODE!);
}

/** For pages: send signed-out visitors to the passcode screen. */
export async function guardPage() {
  if (!(await isAuthed())) redirect("/login");
  // Everything after this reads the clock and the database, so it must wait for
  // a real request even when the router prefetches the page.
  await io();
}

/** For server actions, which are reachable by direct POST. */
export async function guardAction() {
  if (!(await isAuthed())) throw new Error("Not signed in");
}
