"use client";

import { useAuth } from "./AuthProvider";
import { WorkspaceDialog } from "./WorkspaceDialog";
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FilePlus2,
  Files,
  CircleUserRound,
  PanelLeftClose,
  PanelLeftOpen,
  FlaskConical,
  LogOut,
  ShieldCheck,
  HardDrive,
  Sun,
  Moon,
  Monitor,
  ChevronDown,
  Check,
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
import "./workspace-nav.css";

export function ReclaimLogo({ size = "md" }: { size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-7 w-7" : "h-8 w-8";
  const icon = size === "sm" ? "h-3.5 w-3.5" : "h-4 w-4";
  return (
    <span
      className={`flex ${box} shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-white shadow-sm`}
    >
      <Scale className={icon} />
    </span>
  );
}

const themes = [
  {value: "light", label: "Light", Icon: Sun},
  {value: "dark", label: "Dark", Icon: Moon},
  {value: "system", label: "System", Icon: Monitor},
] as const;

export function ThemePicker() {
  const [theme, setTheme] = React.useState<typeof themes[number]["value"]>("system");
  const [open, setOpen] = React.useState(false);
  const root = React.useRef<HTMLDivElement>(null);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();
  const active = themes.find(item => item.value === theme)!;
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem("reclaim-theme");
      if (saved === "light" || saved === "dark") {
        setTheme(saved);
        document.documentElement.dataset.theme = saved;
      }
    } catch { /* The system preference still works without storage. */ }
  }, []);
  React.useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus({preventScroll:true});
  }
  return (
    <div className="theme-picker" ref={root}
      onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={e => { if (open && e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <button type="button" ref={trigger} className="theme-trigger" aria-expanded={open}
        aria-controls={id} aria-label={"Colour theme: " + active.label} title={"Colour theme: " + active.label}
        onClick={() => setOpen(!open)}>
        <active.Icon key={theme} size={18} aria-hidden/>
        <span>{active.label}</span><ChevronDown size={14} aria-hidden/>
      </button>
      {open && <div id={id} role="group" aria-label="Appearance" className="theme-options">
        <p>Appearance</p>
        {themes.map(({value,label,Icon}) =>
          <button type="button" key={value} aria-pressed={value === theme} onClick={() => {
            document.documentElement.dataset.theme = value;
            setTheme(value);
            try { localStorage.setItem("reclaim-theme", value); } catch { /* Tab only. */ }
            close();
          }}>
            <Icon size={18} aria-hidden/>{label}
            {value === theme && <Check size={16} aria-hidden/>}
          </button>)}
      </div>}
    </div>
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
  const [compact, setCompact] = React.useState(false);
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
  const current = (path === "/dashboard" && buyersActive) || path.startsWith("/buyer/") ? "/dashboard#buyers" : path;
  const items = [
    ["/dashboard", "Overview", LayoutDashboard],
    ["/dashboard#buyers", "Buyers", Users],
    ["/invoices/new", demo ? "Sample invoices" : "Add Invoice", demo ? Files : FilePlus2],
    ["/settings", "Settings", Settings],
    ["/about", "About & data", Info],
  ] as const;
  const navigation = <nav aria-label="Workspace" className="rail-nav">
    <p>Workspace</p>
    {items.filter(([href])=>!readOnly || href!=='/invoices/new').map(([href, label, Icon]) =>
      <React.Fragment key={href}>
        {href === "/settings" && <p>Preferences</p>}
        <Link href={href} aria-label={label} title={label}
          onClick={() => { setBuyersActive(href.endsWith("#buyers")); close(); }}
          aria-current={current === href ? "page" : undefined}>
          <Icon size={18} strokeWidth={1.8}/><span>{label}</span>
        </Link>
      </React.Fragment>)}
  </nav>;
  const mode = demo ? "Synthetic demo · This tab" : configured ? (user ? (cloud ? "Personal dashboard · Supabase" : "Personal dashboard · Connecting…") : "Public access") : "Local · This browser only";
  const status = <span className="text-xs text-slate-600">{mode}
    {(demo || !configured || cloud) && (saved ? " · Saved" : " · Unsaved")}
  </span>;
  const ModeIcon = demo ? FlaskConical : configured ? ShieldCheck : HardDrive;
  const saveState = configured && !demo && !cloud ? "Connecting…" : saved ? "Saved" : "Unsaved";
  const workspaceName = demo ? "Synthetic demo" : configured ? "Personal workspace" : "Local workspace";
  const workspaceStatus = <div className="rail-status" title={mode + " · " + saveState}>
    <ModeIcon size={18}/>
    <div><strong>{workspaceName}</strong>
      <span>{demo ? "This tab" : configured ? "Supabase" : "This browser"} · {saveState}</span>
    </div>
  </div>;
  const account = configured && <Link className={workspace ? "nav-account" : "whitespace-nowrap text-sm font-semibold"}
    href="/login" aria-label={user ? "Account" : "Sign In"} title={user ? "Account" : "Sign In"}>
    {workspace && <CircleUserRound size={19}/>}<span>{user ? "Account" : "Sign In"}</span>
  </Link>;
  return (
    <div className={workspace ? "workspace-shell" : ""} data-compact={compact}>
      {workspace && <aside className="no-print workspace-rail">
        <div className="rail-brand"><Link href="/" aria-label="Reclaim AI"><ReclaimLogo/><span>Reclaim AI</span></Link></div>
        {navigation}
        {workspaceStatus}
      </aside>}
      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-slate-200">
          <div className={workspace ? "workspace-tools" : "mx-auto flex h-14 max-w-[1168px] items-center justify-between gap-2 px-3 md:px-6"}>
            {workspace ? <>
              <button className="mobile-menu" aria-label="Open navigation" onClick={() => setPanel("menu")}><Menu size={20}/></button>
              <button className="rail-toggle" aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
                title={compact ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!compact} onClick={() => setCompact(v => !v)}>
                {compact ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}
              </button>
              <button className="nav-search" aria-label="Search workspace" title="Search buyers and invoices (Ctrl or ⌘ K)" onClick={() => setPanel("search")}>
                <SearchIcon size={17}/><span>Search buyers &amp; invoices</span>
                <kbd>Ctrl / ⌘ K</kbd>
              </button>
            </> : brand}
            <div className="ml-auto flex items-center gap-2 sm:gap-4">
              {!workspace && <Link href="/about" className="hidden text-sm sm:block">About &amp; data</Link>}
              <ThemePicker/>{account}
              {(demo || (workspace && (!configured || cloud))) && <button className="nav-demo" disabled={!saved} onClick={toggleDemo}>
                {demo ? <LogOut size={16}/> : <FlaskConical size={16}/>}
                {demo ? "Exit demo" : "Try Demo"}
              </button>}
            </div>
          </div>
          {workspace ? <div className="mobile-mode"><ModeIcon size={14}/>{workspaceName}<span>{saveState}</span></div>
            : <div className="mx-auto max-w-[1168px] px-4 pb-2 md:px-6">{status}</div>}
        </header>
        {workspaceBar}
        {workspace && panel === "menu" && <WorkspaceDialog title="Navigation" close={close} drawer>{brand}{navigation}{workspaceStatus}</WorkspaceDialog>}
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
