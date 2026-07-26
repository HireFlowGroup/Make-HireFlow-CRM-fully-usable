"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

export function AuthScreen({ supabase }: { supabase: SupabaseClient }) {
  const [mode, setMode] = useState<"login"|"signup">("login");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMessage("");
    const result = mode === "login"
      ? await supabase.auth.signInWithPassword({email,password})
      : await supabase.auth.signUp({email,password});
    if (result.error) setMessage(result.error.message);
    else if (mode === "signup" && !result.data.session) setMessage("Controleer je e-mail om je account te bevestigen.");
    setBusy(false);
  }

  return <main className="grid min-h-screen place-items-center bg-[#071426] p-5">
    <section className="w-full max-w-md rounded-3xl bg-white p-8 shadow-2xl">
      <div className="mb-8 flex items-center gap-3">
        <div className="gold grid h-12 w-12 place-items-center rounded-xl font-black text-[#071426]">HF</div>
        <div><div className="text-xl font-black">HIREFLOW</div><div className="text-[10px] tracking-[.35em] text-slate-400">GROUP</div></div>
      </div>
      <div className="text-xs font-black uppercase tracking-[.18em] text-amber-600">HireFlow CRM</div>
      <h1 className="mt-2 text-3xl font-black">{mode==="login"?"Inloggen":"Account aanmaken"}</h1>
      <p className="mt-2 text-sm text-slate-500">Je bedrijfsgegevens worden veilig per account opgeslagen.</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <label className="block text-sm font-bold">E-mailadres<input className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal outline-none focus:border-amber-400" type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label className="block text-sm font-bold">Wachtwoord<input className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal outline-none focus:border-amber-400" type="password" minLength={6} required value={password} onChange={e=>setPassword(e.target.value)}/></label>
        {message && <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{message}</div>}
        <button disabled={busy} className="gold w-full rounded-xl py-3 font-black text-[#071426] disabled:opacity-60">{busy?"Even geduld...":mode==="login"?"Inloggen":"Account aanmaken"}</button>
      </form>
      <button className="mt-5 w-full text-sm font-bold text-slate-500" onClick={()=>{setMode(mode==="login"?"signup":"login");setMessage("")}}>
        {mode==="login"?"Nog geen account? Maak er één aan":"Al een account? Log in"}
      </button>
    </section>
  </main>
}
