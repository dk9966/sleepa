"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Brand } from "@/components/Brand";
import { api, type User } from "@/lib/api";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    api<{ user: User | null }>("/auth/me")
      .then((data) => {
        if (!data.user) {
          router.replace("/login");
          return;
        }
        setUser(data.user);
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  async function logout() {
    await api("/auth/logout", { method: "POST" });
    router.replace("/");
  }

  if (!user) {
    return <p className="page-status">Loading…</p>;
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <Brand href="/app" />
        <nav className="app-nav">
          <NavLink href="/app" pathname={pathname}>
            Home
          </NavLink>
          <NavLink href="/app/groups" pathname={pathname}>
            Groups
          </NavLink>
          <NavLink href="/app/public" pathname={pathname}>
            Public
          </NavLink>
          <NavLink href="/app/settings" pathname={pathname}>
            Settings
          </NavLink>
        </nav>
        <button className="btn btn--ghost btn--small" type="button" onClick={logout}>
          Log out
        </button>
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}

function NavLink({
  href,
  pathname,
  children,
}: {
  href: string;
  pathname: string;
  children: React.ReactNode;
}) {
  const active = href === "/app" ? pathname === "/app" : pathname.startsWith(href);
  return (
    <Link className={`app-nav__link${active ? " app-nav__link--active" : ""}`} href={href}>
      {children}
    </Link>
  );
}
