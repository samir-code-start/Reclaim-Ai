"use client";

import { useAuth } from "./AuthProvider";
import { WorkspaceDialog } from "./WorkspaceDialog";
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FilePlus2,
  Info,
  LayoutDashboard,
  Scale,
  Settings,
  Users,
  Menu,
  Search as SearchIcon,
} from "lucide-react";
import { LEGAL_DISCLAIMER } from "@/engine/constants";
import { useReclaim } from "@/components/ReclaimProvider";

export function ReclaimLogo({ size = "md" }: { size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-7 w-7" : "h-8 w-8";
  const icon = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  return (
    <span
      className={`flex ${box} shrink-0 items-center justify-center rounded-lg bg-[#465bd6] text-white shadow-sm`}
    >
      <Scale className={icon} />
    </span>
  );
}

export function ThemePicker() {
  const [theme, setTheme] = React.useState("system");
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem("reclaim-theme");
      if (saved === "light" || saved === "dark") setTheme(saved);
    } catch { /* The system preference still works without storage. */ }
  }, []);
  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return (
    <select aria-label="Colour theme" value={theme}
      className="rounded-full border border-slate-200 bg-white px-2 py-1 text-xs"
      onChange={event => {
        const value = event.target.value;
        setTheme(value);
        try { localStorage.setItem("reclaim-theme", value); } catch { /* Tab only. */ }
      }}>
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  );
}

function Search({ close }: { close: () => void }) {
  const { cases } = useReclaim();
  const [query, setQuery] = React.useState("");
  const term = query.trim().toLowerCase();
  const matches = cases.flatMap(c => {
    const base = "/buyer/" + encodeURIComponent(c.buyer.id);
    const results = c.buyer.name.toLowerCase().includes(term)
      ? [{ href: base, name: c.buyer.name, detail: "Buyer" }] : [];
    if (term) for (const {invoice} of c.invoices) {
      if (invoice.invoiceNumber.toLowerCase().includes(term)) {
        results.push({href: base + "#invoice-" + encodeURIComponent(invoice.id),
          name: invoice.invoiceNumber, detail: c.buyer.name});
      }
    }
    return results;
  });
  return <WorkspaceDialog title="Search workspace" close={close}>
    <input type="search" aria-label="Buyer or invoice" placeholder="Buyer name or invoice number"
      value={query} onChange={e => setQuery(e.target.value)}
      className="w-full rounded-lg border border-slate-300 px-3 text-sm"/>
    <div className="divide-y divide-slate-200 text-sm">
      {!matches.length && <p role="status">No matches in this workspace on the reporting date.</p>}
      {matches.map(result => <Link key={result.href} href={result.href} onClick={close}
        className="block rounded-lg px-3 py-3 hover:bg-slate-50">
        <strong>{result.name}</strong><span className="block text-xs text-slate-600">{result.detail}</span>
      </Link>)}
    </div>
  </WorkspaceDialog>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { configured, user } = useAuth();
  const path = usePathname();
  const { state, toggleDemo, saved, cloud, workspaceBar, readOnly } = useReclaim();
  const demo = state.isJudgeMode;
  const workspace = (!configured || (!!user)) && path !== "/" && path !== "/login";
  const [buyersActive, setBuyersActive] = React.useState(false);
  const [panel, setPanel] = React.useState<"menu" | "search" | null>(null);
  const close = () => setPanel(null);
  React.useEffect(() => {
    close();
    if (!workspace) return;
    const updateAnchor = () => setBuyersActive(location.hash === "#buyers");
    updateAnchor();
    window.addEventListener("hashchange", updateAnchor);
    window.addEventListener("popstate", updateAnchor);
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]")) setPanel("search");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("keydown", shortcut);
      window.removeEventListener("hashchange", updateAnchor);
      window.removeEventListener("popstate", updateAnchor);
    };
  }, [workspace, path]);

  if (path === "/") return <>{children}</>;
  const brand = <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
    <ReclaimLogo/> Reclaim AI
  </Link>;
  const current = path === "/dashboard" && buyersActive ? "/dashboard#buyers" : path;
  const items = [
    ["/dashboard", "Overview", LayoutDashboard],
    ["/dashboard#buyers", "Buyers", Users],
    ["/invoices/new", demo ? "Sample invoices" : "Add Invoice", FilePlus2],
    ["/settings", "Settings", Settings],
    ["/about", "About & data", Info],
  ] as const;
  const navigation = <nav aria-label="Workspace" className="space-y-1">
    {items.filter(([href])=>!readOnly || href!=='/invoices/new').map(([href, label, Icon]) =>
      <Link href={href} key={href} onClick={() => { setBuyersActive(href.endsWith("#buyers")); close(); }} aria-current={current === href ? "page" : undefined}
        className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-slate-100 aria-[current=page]:bg-indigo-50 aria-[current=page]:text-indigo-800">
        <Icon size={17}/>{label}
      </Link>)}
  </nav>;
  const mode = demo ? "Synthetic demo · This tab" : configured ? (user ? (cloud ? "Personal dashboard · Supabase" : "Personal dashboard · Connecting…") : "Public access") : "Local · This browser only";
  const status = <span className="text-xs text-slate-600">{mode}
    {(demo || !configured || cloud) && (saved ? " · Saved" : " · Unsaved")}
  </span>;
  const account = configured && <Link className="whitespace-nowrap text-sm font-semibold" href="/login">{user ? "Account" : "Sign In"}</Link>;
  return (
    <div className={workspace ? "workspace-shell" : ""}>
      {workspace && <aside className="no-print fixed inset-y-0 left-0 hidden w-[220px] flex-col gap-8 overflow-y-auto border-r border-slate-200 bg-slate-50 p-4 md:flex">
        {brand}
        {navigation}
        <div className="mt-auto border-t border-slate-200 pt-4">{status}</div>
      </aside>}
      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-slate-200">
          <div className="mx-auto flex h-14 max-w-[1168px] items-center justify-between gap-2 px-3 md:px-6">
            {workspace ? <>
              <button className="md:hidden" aria-label="Open navigation" onClick={() => setPanel("menu")}><Menu size={20}/></button>
              <button className="flex min-w-0 items-center gap-2 rounded-full bg-slate-50 px-3 py-2 text-sm text-slate-600" aria-label="Search workspace" onClick={() => setPanel("search")}>
                <SearchIcon size={17}/><span className="hidden lg:inline">Search buyers &amp; invoices</span>
                <kbd className="hidden rounded border border-slate-200 px-1 text-xs md:inline">⌘ / Ctrl K</kbd>
              </button>
            </> : brand}
            <div className="ml-auto flex items-center gap-2 sm:gap-4">
              {!workspace && <Link href="/about" className="hidden text-sm sm:block">About &amp; data</Link>}
              <ThemePicker/>{account}
              {(demo || (workspace && (!configured || cloud))) && <button className="whitespace-nowrap rounded-full border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-50" disabled={!saved} onClick={toggleDemo}>
                {demo ? "Exit demo" : "Try Demo"}
              </button>}
            </div>
          </div>
          <div className={workspace ? "px-4 pb-2 md:hidden" : "mx-auto max-w-[1168px] px-4 pb-2 md:px-6"}>{status}</div>
        </header>
        {workspaceBar}
        {workspace && panel === "menu" && <WorkspaceDialog title="Navigation" close={close} drawer>{brand}{navigation}</WorkspaceDialog>}
        {workspace && panel === "search" && <Search close={close}/>}
        <main className="mx-auto w-full min-w-0 max-w-[1168px] flex-1 px-4 py-6 md:px-6">
          {children}
        </main>
        <footer className="border-t border-slate-200 px-4 py-4 text-center text-xs text-slate-600">
          <p>{LEGAL_DISCLAIMER}</p>
          <p className="no-print mt-1">{demo ? "Synthetic records stay in this tab. Exit demo to clear them." : configured ? (user ? "Your personal workspace saves to your private Supabase row." : "Sign in to open your private personal workspace.") : "Records are saved in this browser only. Clearing site data removes them."}</p>
        </footer>
      </div>
    </div>
  );
}
