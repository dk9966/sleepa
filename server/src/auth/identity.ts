export type AuthProvider = "apple" | "google";

export function fallbackEmail(provider: AuthProvider, subject: string): string {
  const slug = subject.replace(/[^a-z0-9]/gi, "").slice(0, 16) || "user";
  return `${provider}-${slug}@sleepa.local`;
}
