"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Calculator, ChevronDown, CircleCheck, Eye, EyeOff, FileCheck2, FileText, Mail, Moon, Scale, Sun, Upload } from "lucide-react";
import { ThemePicker } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { useReclaim } from "@/components/ReclaimProvider";
import "./welcome.css";

const features = [
  [Calculator,"Calculate clearly","Get due dates and interest estimates."],
  [FileCheck2,"Verify evidence","Confirm invoice details from the file."],
  [Mail,"Draft grounded follow-ups","Use the invoice and due figures."],
  [CircleCheck,"Review before sending","Keep control with manual approval."],
] as const;
const steps = [
  [Upload,"Upload invoice","Add your invoice file (PDF or image)."],
  [FileText,"Confirm details","Check the key invoice and due date details."],
  [Mail,"Prepare follow-up","Get a ready message with the relevant figures."],
] as const;

function Papers() {
  return <svg className="papers" viewBox="0 0 170 164" fill="none" aria-hidden="true">
    <g transform="rotate(11 85 82)" stroke="currentColor">
      <rect x="14" y="55" width="92" height="106" rx="9" fill="currentColor" fillOpacity=".06" opacity=".32"/>
      <path d="M48 12Q48 3 57 3H122L151 30V130Q151 139 142 139H57Q48 139 48 130Z" fill="currentColor" fillOpacity=".1" strokeOpacity=".32"/>
      <path d="M122 3V24Q122 30 129 30H151" stroke="none" fill="currentColor" opacity=".18"/>
      <path d="M68 42h39M68 62h67M68 76h67M68 90h41M68 104h26" strokeWidth="4" strokeLinecap="round" opacity=".43"/>
    </g>
  </svg>;
}

export default function LandingPage() {
  const auth=useAuth();
  const {saved,toggleDemo}=useReclaim();
  const router=useRouter();
  const [register,setRegister]=useState(false);
  const [visible,setVisible]=useState(false);
  const [busy,setBusy]=useState(false);
  const email=useRef<HTMLInputElement>(null);
  const returning=auth.judgeMode || Boolean(auth.user && auth.adminConfigured && auth.sessionSynced);
  useEffect(()=>{
    if (returning) router.replace("/dashboard");
  },[returning,router]);
  if (returning || auth.loading) return <p className="p-8 text-center" role="status">Opening Reclaim…</p>;

  function choose(create:boolean) {
    if (busy) return;
    setRegister(create);
    setVisible(false);
    auth.clearError();
    email.current?.focus();
  }
  async function submit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !auth.adminConfigured) return;
    const data=new FormData(event.currentTarget);
    setBusy(true);
    const action=register ? auth.signUpWithEmail : auth.signInWithEmail;
    try { await action(String(data.get("email")),String(data.get("password"))); }
    finally { setBusy(false); }
  }
  return <div className="welcome">
    <header><nav aria-label="Main">
      <Link href="/" className="wordmark"><Scale strokeWidth={1.45} size={32}/>Reclaim AI</Link>
      <Link href="/about">About</Link>
      <div className="appearance"><Sun size={19}/><Moon size={18}/><ChevronDown size={14}/><ThemePicker/></div>
      {auth.configured && <a className="accent" href="#auth-email" onClick={e=>{e.preventDefault();choose(false);}}>Sign in</a>}
    </nav></header>
    <main>
      <div className="intro">
        <section className="pitch">
          <Papers/>
          <span className="tag">Invoice recovery for Indian MSMEs</span>
          <h1>Get paid what you are<br className="wide-break"/> owed, with proof.</h1>
          <p>Track overdue invoices, verify the evidence and prepare accurate follow-ups for your business.</p>
          <strong>{auth.configured ? "AI reads and drafts. The calculation engine does the math." : "Read invoices and prepare follow-ups on this device."}</strong>
          <div className="actions">
            <button className="primary" disabled={!saved || busy} onClick={toggleDemo}>Try Demo</button>
            {auth.configured && <button className="accent" disabled={busy} onClick={()=>choose(true)}>Create an account</button>}
          </div>
        </section>
        <section className="account" aria-labelledby="welcome-heading">
          <h2 id="welcome-heading">Welcome to Reclaim</h2>
          {auth.configured ? <>
            <div className="modes">
              {[false,true].map(create=><button key={String(create)} aria-pressed={register===create} disabled={busy}
                onClick={()=>choose(create)}>{create?"Create account":"Sign in"}</button>)}
            </div>
            <form onSubmit={submit}>
              <label htmlFor="auth-email">Email</label>
              <input id="auth-email" name="email" ref={email} type="email" autoComplete="email" placeholder="Enter your email" required/>
              <label htmlFor="auth-password">Password</label>
              <div className="password">
                <input key={String(register)} id="auth-password" name="password" required minLength={6}
                  type={visible?"text":"password"} autoComplete={register?"new-password":"current-password"}
                  placeholder={register?"At least 6 characters":"Enter your password"}/>
                <button type="button" aria-label={visible?"Hide password":"Show password"} onClick={()=>setVisible(!visible)}>
                  {visible?<EyeOff size={18}/>:<Eye size={18}/>}
                </button>
              </div>
              {(auth.error || auth.adminConfigured===false) && <p role="alert">{auth.error || "Sign-in unavailable. Try the demo below."}</p>}
              <button className="primary" type="submit" disabled={busy || !auth.adminConfigured}>
                {busy?"Please wait…":register?"Create account":"Sign in"}
              </button>
            </form>
          </> : <><p className="local-copy">Your private workspace is saved in this browser on this device.</p>
            <Link className="primary" href="/dashboard">Open Dashboard</Link></>}
          <div className="divider">or</div>
          <button className="accent" aria-label="Explore synthetic workspace" disabled={!saved || busy} onClick={toggleDemo}>
            {auth.configured?"Try demo without signing up":"Explore sample data"}
          </button>
          <p>Temporary workspace with synthetic sample data.</p>
        </section>
      </div>
      <section className="benefits" aria-label="Features">
        {features.map(([Icon,title,copy])=><div className="item" key={title}>
          <i><Icon/></i><div><h3>{title}</h3><p>{copy}</p></div>
        </div>)}
      </section>
      <section className="how"><h2>How it works</h2>
        <div className="steps">{steps.map(([Icon,title,copy],i)=><Fragment key={title}>
          {i>0 && <ArrowRight size={22} aria-hidden="true"/>}
          <div className="item"><i><Icon/></i><div><h3>{title}</h3><p>{copy}</p></div></div>
        </Fragment>)}</div>
      </section>
      <footer>Not legal advice. Verify with your CA.</footer>
    </main>
  </div>;
}
