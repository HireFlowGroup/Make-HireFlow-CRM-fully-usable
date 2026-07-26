"use client";

import { useEffect, useMemo, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { Building2, CalendarCheck, Contact, LayoutDashboard, LogOut, Mail, MessageSquare, Phone, Plus, Search, Settings, SlidersHorizontal, Target, Trash2, Users, X } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { seedCompanies } from "@/lib/seed";
import type { Company, CompanyStatus } from "@/lib/types";
import { AuthScreen } from "./auth-screen";

const statuses: CompanyStatus[] = ["Nieuw","Gemaild","Reactie","Gesprek","Offerte","Klant"];
const nav = [[LayoutDashboard,"Dashboard"],[SlidersHorizontal,"Pipeline"],[Building2,"Bedrijven"],[Contact,"Contactpersonen"],[CalendarCheck,"Taken & follow-ups"],[Mail,"E-mails"],[Settings,"Instellingen"]] as const;

function Metric({label,value,Icon}:{label:string,value:number,Icon:any}) {
  return <div className="card p-5"><div className="mb-4 flex items-center justify-between"><div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600"><Icon size={20}/></div><span className="text-xs text-slate-400">Live</span></div><div className="text-3xl font-black">{value}</div><div className="mt-1 text-sm font-semibold text-slate-500">{label}</div></div>
}

export function HireFlowApp() {
  const [supabase] = useState<SupabaseClient>(()=>createSupabaseBrowserClient());
  const [session,setSession] = useState<Session|null>(null);
  const [authReady,setAuthReady] = useState(false);
  const [companies,setCompanies] = useState<Company[]>([]);
  const [loading,setLoading] = useState(true);
  const [query,setQuery] = useState("");
  const [selected,setSelected] = useState<Company|null>(null);
  const [editing,setEditing] = useState<Company|null>(null);
  const [showForm,setShowForm] = useState(false);
  const [notice,setNotice] = useState("");

  useEffect(()=>{
    supabase.auth.getSession().then(({data})=>{setSession(data.session);setAuthReady(true)});
    const {data:sub}=supabase.auth.onAuthStateChange((_event,s)=>{setSession(s);setAuthReady(true)});
    return ()=>sub.subscription.unsubscribe();
  },[supabase]);

  useEffect(()=>{
    if (!session) { setCompanies([]); setLoading(false); return; }
    void loadCompanies();
  },[session]);

  async function loadCompanies() {
    if (!session) return;
    setLoading(true); setNotice("");
    const {data,error} = await supabase.from("companies").select("*").order("created_at",{ascending:false});
    if (error) { setNotice(`Databasefout: ${error.message}`); setLoading(false); return; }
    if (!data || data.length===0) {
      const rows = seedCompanies.map(c=>({...c,owner_id:session.user.id}));
      const seeded = await supabase.from("companies").insert(rows).select("*");
      if (seeded.error) setNotice(`Startgegevens konden niet worden toegevoegd: ${seeded.error.message}`);
      else setCompanies((seeded.data||[]) as Company[]);
    } else setCompanies(data as Company[]);
    setLoading(false);
  }

  async function saveCompany(formData: FormData) {
    if (!session) return;
    const id = String(formData.get("id")||"");
    const payload = {
      owner_id: session.user.id,
      name: String(formData.get("name")||"").trim(),
      city: String(formData.get("city")||"").trim(),
      sector: String(formData.get("sector")||"").trim(),
      contact_name: String(formData.get("contact_name")||"").trim(),
      contact_email: String(formData.get("contact_email")||"").trim(),
      contact_phone: String(formData.get("contact_phone")||"").trim(),
      vacancies: String(formData.get("vacancies")||"").trim(),
      priority: String(formData.get("priority")||"B"),
      status: String(formData.get("status")||"Nieuw"),
      last_action: String(formData.get("last_action")||"") || null,
      follow_up: String(formData.get("follow_up")||"") || null,
      notes: String(formData.get("notes")||"").trim(),
    };
    if (!payload.name) return;
    const result = id
      ? await supabase.from("companies").update(payload).eq("id",id).select("*").single()
      : await supabase.from("companies").insert(payload).select("*").single();
    if (result.error) setNotice(result.error.message);
    else {
      const saved=result.data as Company;
      setCompanies(prev=>id?prev.map(c=>c.id===id?saved:c):[saved,...prev]);
      setShowForm(false); setEditing(null); setSelected(saved); setNotice("Opgeslagen.");
    }
  }

  async function changeStatus(company:Company,status:CompanyStatus) {
    const {data,error}=await supabase.from("companies").update({status,last_action:new Date().toISOString().slice(0,10)}).eq("id",company.id).select("*").single();
    if (error) setNotice(error.message);
    else {
      const saved=data as Company; setCompanies(prev=>prev.map(c=>c.id===saved.id?saved:c));
      if(selected?.id===saved.id)setSelected(saved);
    }
  }

  async function deleteCompany(company:Company) {
    if (!confirm(`${company.name} verwijderen?`)) return;
    const {error}=await supabase.from("companies").delete().eq("id",company.id);
    if(error)setNotice(error.message); else {setCompanies(prev=>prev.filter(c=>c.id!==company.id));setSelected(null);setNotice("Bedrijf verwijderd.");}
  }

  const filtered=useMemo(()=>companies.filter(c=>[c.name,c.city,c.sector,c.contact_name,c.contact_email,c.vacancies].join(" ").toLowerCase().includes(query.toLowerCase())),[companies,query]);
  const count=(s:CompanyStatus)=>companies.filter(c=>c.status===s).length;
  const followups=companies.filter(c=>c.follow_up).sort((a,b)=>(a.follow_up||"").localeCompare(b.follow_up||"")).slice(0,6);

  if(!authReady) return <div className="grid min-h-screen place-items-center bg-[#071426] text-white">Laden...</div>;
  if(!session) return <AuthScreen supabase={supabase}/>;

  return <div className="min-h-screen">
    <aside className="desktop-sidebar fixed inset-y-0 left-0 z-20 w-72 bg-[#071426] px-5 py-6 text-white">
      <div className="mb-10 flex items-center gap-3"><div className="gold grid h-11 w-11 place-items-center rounded-xl font-black text-[#071426]">HF</div><div><div className="font-black tracking-wide">HIREFLOW</div><div className="text-[10px] tracking-[.35em] text-slate-400">GROUP</div></div></div>
      <nav className="space-y-1">{nav.map(([Icon,label],i)=><a className={`sidebar-link ${i===0?"active":""}`} href={i===0?"/":"#workspace"} key={label}><Icon size={18}/>{label}</a>)}</nav>
      <div className="absolute bottom-6 left-5 right-5 rounded-2xl border border-white/10 bg-white/5 p-4"><div className="truncate text-sm font-bold">{session.user.email}</div><button onClick={()=>supabase.auth.signOut()} className="mt-3 flex items-center gap-2 text-xs text-slate-300"><LogOut size={14}/>Uitloggen</button></div>
    </aside>

    <div className="page-shell ml-72">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur"><div className="flex h-20 items-center gap-4 px-6 lg:px-10"><div className="relative max-w-2xl flex-1"><Search className="absolute left-4 top-3.5 text-slate-400" size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-12 pr-4 outline-none focus:border-amber-400" placeholder="Zoek bedrijven, contacten of vacatures..."/></div><button onClick={()=>{setEditing(null);setShowForm(true)}} className="gold flex items-center gap-2 rounded-xl px-5 py-3 font-black text-[#071426]"><Plus size={18}/>Nieuw bedrijf</button></div></header>

      <main className="p-6 lg:p-10">
        <div className="mb-7"><div className="text-sm font-black uppercase tracking-[.18em] text-amber-600">HireFlow CRM · live database</div><h1 className="mt-2 text-4xl font-black tracking-tight">Goedemorgen, Abdiwaasa</h1><p className="mt-2 text-slate-500">Alle wijzigingen worden nu permanent in Supabase opgeslagen.</p>{notice&&<div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{notice}</div>}</div>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6"><Metric label="Totaal leads" value={companies.length} Icon={Users}/><Metric label="Mails verstuurd" value={count("Gemaild")} Icon={Mail}/><Metric label="Reacties" value={count("Reactie")} Icon={MessageSquare}/><Metric label="Gesprekken" value={count("Gesprek")} Icon={Phone}/><Metric label="Offertes" value={count("Offerte")} Icon={Target}/><Metric label="Klanten" value={count("Klant")} Icon={Building2}/></section>

        <section id="workspace" className="mt-6 grid gap-6 xl:grid-cols-[1fr_350px]">
          <div className="card min-w-0 p-5"><div className="mb-5 flex items-center justify-between"><div><h2 className="text-xl font-black">Pipeline</h2><p className="text-sm text-slate-500">{loading?"Bedrijven laden...":"Klik op een bedrijf voor het dossier."}</p></div><div className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">{companies.length} bedrijven</div></div>
            <div className="pipeline">{statuses.map(status=><div className="pipeline-col" key={status}><div className="flex items-center justify-between font-bold"><span>{status}</span><span className="rounded-full bg-white px-2 py-1 text-xs">{count(status)}</span></div>{filtered.filter(c=>c.status===status).map(c=><button onClick={()=>setSelected(c)} className="company-card" key={c.id}><div className="flex items-start justify-between gap-2"><div className="font-bold">{c.name}</div><span className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-black">{c.priority}</span></div><div className="mt-1 text-xs text-slate-500">{c.city} · {c.sector}</div><select value={c.status} onClick={e=>e.stopPropagation()} onChange={e=>void changeStatus(c,e.target.value as CompanyStatus)} className="mt-3 w-full rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs">{statuses.map(s=><option key={s}>{s}</option>)}</select></button>)}</div>)}</div>
          </div>
          <aside className="space-y-6"><div className="card p-5"><div className="mb-4 flex items-center gap-2"><CalendarCheck className="text-amber-600" size={20}/><h2 className="font-black">Taken & follow-ups</h2></div><div className="space-y-3">{followups.length?followups.map(c=><button onClick={()=>setSelected(c)} className="w-full rounded-2xl border border-slate-100 p-4 text-left" key={c.id}><div className="font-bold">{c.name}</div><div className="mt-1 text-xs text-slate-500">Follow-up · {c.follow_up}</div></button>):<p className="text-sm text-slate-500">Geen follow-ups gepland.</p>}</div></div><div className="card p-5"><h2 className="font-black">Conversie</h2><div className="mt-4 text-4xl font-black">{companies.length?Math.round(count("Klant")/companies.length*100):0}%</div><p className="mt-2 text-sm text-slate-500">Van lead naar klant</p></div></aside>
        </section>
      </main>
    </div>

    {selected&&<div className="fixed inset-0 z-40 bg-slate-950/45 p-3 backdrop-blur-sm" onClick={()=>setSelected(null)}><div onClick={e=>e.stopPropagation()} className="ml-auto h-full max-w-xl overflow-y-auto rounded-3xl bg-white p-7 shadow-2xl"><button onClick={()=>setSelected(null)} className="float-right rounded-xl bg-slate-100 p-2"><X/></button><div className="text-xs font-black uppercase tracking-widest text-amber-600">Bedrijfsdossier</div><h2 className="mt-2 text-3xl font-black">{selected.name}</h2><p className="mt-1 text-slate-500">{selected.city} · {selected.sector}</p><div className="mt-7 grid gap-4 sm:grid-cols-2">{[["Contactpersoon",selected.contact_name||"—"],["E-mail",selected.contact_email||"—"],["Telefoon",selected.contact_phone||"—"],["Vacatures",selected.vacancies||"—"],["Prioriteit",selected.priority],["Follow-up",selected.follow_up||"—"]].map(([a,b])=><div className="rounded-2xl bg-slate-50 p-4" key={a}><div className="text-xs font-bold uppercase text-slate-400">{a}</div><div className="mt-2 break-words font-semibold">{b}</div></div>)}</div>{selected.notes&&<div className="mt-5 rounded-2xl bg-slate-50 p-5"><div className="text-xs font-bold uppercase text-slate-400">Notities</div><p className="mt-2 whitespace-pre-wrap">{selected.notes}</p></div>}<div className="mt-6 flex gap-3"><button onClick={()=>{setEditing(selected);setShowForm(true)}} className="gold flex-1 rounded-xl py-3 font-black text-[#071426]">Bewerken</button><button onClick={()=>void deleteCompany(selected)} className="rounded-xl bg-red-50 px-4 text-red-600"><Trash2/></button></div></div></div>}

    {showForm&&<div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/45 p-4 backdrop-blur-sm"><form action={saveCompany} className="max-h-[94vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-7 shadow-2xl"><div className="flex items-center justify-between"><h2 className="text-2xl font-black">{editing?"Bedrijf bewerken":"Nieuw bedrijf"}</h2><button type="button" onClick={()=>{setShowForm(false);setEditing(null)}} className="rounded-xl bg-slate-100 p-2"><X/></button></div><input type="hidden" name="id" defaultValue={editing?.id||""}/><div className="mt-6 grid gap-4 sm:grid-cols-2">
      {([["name","Bedrijfsnaam"],["city","Plaats"],["sector","Branche"],["contact_name","Contactpersoon"],["contact_email","E-mail"],["contact_phone","Telefoon"],["vacancies","Vacatures / behoefte"]] as const).map(([n,l])=><label className="text-sm font-bold" key={n}>{l}<input required={n==="name"} name={n} defaultValue={editing?.[n]||""} className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal outline-none focus:border-amber-400"/></label>)}
      <label className="text-sm font-bold">Prioriteit<select name="priority" defaultValue={editing?.priority||"B"} className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal"><option>A</option><option>B</option><option>C</option></select></label>
      <label className="text-sm font-bold">Status<select name="status" defaultValue={editing?.status||"Nieuw"} className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal">{statuses.map(s=><option key={s}>{s}</option>)}</select></label>
      <label className="text-sm font-bold">Laatste actie<input type="date" name="last_action" defaultValue={editing?.last_action||""} className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
      <label className="text-sm font-bold">Follow-up<input type="date" name="follow_up" defaultValue={editing?.follow_up||""} className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
      <label className="text-sm font-bold sm:col-span-2">Notities<textarea name="notes" rows={4} defaultValue={editing?.notes||""} className="mt-2 w-full rounded-xl border border-slate-200 p-3 font-normal"/></label>
    </div><button className="gold mt-6 w-full rounded-xl py-3 font-black text-[#071426]">Opslaan in Supabase</button></form></div>}
  </div>
}
