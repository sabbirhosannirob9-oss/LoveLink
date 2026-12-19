import { useEffect, useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, CircleHelp, Flag, LockKeyhole, ShieldCheck, UserRoundX } from "lucide-react";
import { supabase } from "../lib/supabase";

type Tab="guide"|"report"|"blocked"|"appeal";
type Person={id:string;nickname:string|null};
export default function SafetyCenterPage({userId}:{userId?:string}) {
 const [tab,setTab]=useState<Tab>("guide");
 const [reason,setReason]=useState("Harassment or bullying");
 const [details,setDetails]=useState("");
 const [target,setTarget]=useState("");
 const [targetId,setTargetId]=useState("");
 const [matches,setMatches]=useState<Person[]>([]);
 const [blocked,setBlocked]=useState<Person[]>([]);
 const [appeal,setAppeal]=useState("");
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const loadBlocks=async()=>{
  if(!supabase||!userId)return;
  const {data,error:e}=await supabase.from("blocks").select("blocked_id").eq("blocker_id",userId);
  if(e){setError(e.message);return;}
  const ids=(data||[]).map(x=>x.blocked_id);
  const {data:profiles}=ids.length?await supabase.from("profiles").select("id,nickname").in("id",ids):{data:[]};
  setBlocked((profiles||[]) as Person[]);
 };
 useEffect(()=>{void loadBlocks();},[userId]);
 const findTarget=async()=>{
  if(!supabase||!userId||target.trim().length<2)return;
  const {data,error:e}=await supabase.from("profiles").select("id,nickname").ilike("nickname","%"+target.trim()+"%").neq("id",userId).limit(10);
  if(e){setError(e.message);return;}setMatches((data||[]) as Person[]);
 };
 const submitReport=async()=>{
  if(!supabase||!userId||!targetId){setError("Choose the account you want to report.");return;}
  const map:Record<string,string>={"Harassment or bullying":"harassment","Sexual content":"sexual_message","Hate speech or threats":"harassment","Spam or scam":"spam","Underage concern":"fake_profile","Impersonation":"fake_profile","Sharing private information":"harassment","Other safety concern":"other"};
  setBusy(true);const {error:e}=await supabase.from("reports").insert({reporter_id:userId,reported_id:targetId,reason:map[reason]||"other",details:details.trim()||null});setBusy(false);
  if(e){setError(e.message);return;}setNotice("Report submitted to the moderation queue.");setDetails("");setTarget("");setTargetId("");setMatches([]);
 };
 const addBlock=async(id:string)=>{
  if(!supabase||!userId)return;const {error:e}=await supabase.from("blocks").upsert({blocker_id:userId,blocked_id:id},{onConflict:"blocker_id,blocked_id"});
  if(e){setError(e.message);return;}setNotice("User blocked for your account.");void loadBlocks();
 };
 const unblock=async(id:string)=>{
  if(!supabase||!userId)return;const {error:e}=await supabase.from("blocks").delete().eq("blocker_id",userId).eq("blocked_id",id);
  if(e){setError(e.message);return;}setNotice("User unblocked.");void loadBlocks();
 };
 const submitAppeal=async()=>{
  if(!supabase||!userId||!appeal.trim())return;setBusy(true);
  const {data:bans,error:be}=await supabase.from("user_bans").select("id").eq("user_id",userId).order("created_at",{ascending:false}).limit(1);
  if(be){setBusy(false);setError(be.message);return;}
  const {error:e}=await supabase.from("user_appeals").insert({user_id:userId,ban_id:bans?.[0]?.id||null,appeal_text:appeal.trim(),status:"pending"});
  setBusy(false);if(e){setError(e.message);return;}setNotice("Appeal submitted. A moderator must review it.");setAppeal("");
 };
 return <div className="narrow-page safety-center-page">
  <div className="page-heading"><div className="eyebrow">YOU'RE IN CONTROL</div><h1>Safety & privacy</h1><p>Account-backed reporting, blocking and appeal tools.</p></div>
  <section className="panel safety-center-panel">
   <div className="safety-tabs" role="tablist" aria-label="Safety center sections">{([{id:"guide",label:"Safety guide"},{id:"report",label:"Report"},{id:"blocked",label:"Blocked"},{id:"appeal",label:"Appeal"}] as const).map(x=><button key={x.id} role="tab" aria-selected={tab===x.id} className={tab===x.id?"active":""} onClick={()=>setTab(x.id)}>{x.label}</button>)}</div>
   {tab==="guide"&&<div className="safety-guide-content"><div className="safety-alert"><AlertTriangle size={18}/><div><b>If you are in immediate danger</b><p>Leave the conversation and contact local emergency services or someone you trust. LoveLink is not an emergency response service.</p></div></div>{[{icon:LockKeyhole,title:"Keep personal details private",body:"Never share passwords, verification codes, financial details, your home address or live location with strangers."},{icon:UserRoundX,title:"Leave uncomfortable conversations",body:"You can end a conversation at any time. You do not owe anyone a reply."},{icon:Flag,title:"Report harmful behaviour",body:"Reports are submitted to the moderation queue for review."},{icon:Ban,title:"Block unwanted contact",body:"Account blocks are stored server-side and apply across sessions."},{icon:ShieldCheck,title:"Understand verification",body:"A camera preview is not identity or age verification."}].map(x=><article className="safety-guide-item" key={x.title}><span><x.icon size={19}/></span><div><b>{x.title}</b><p>{x.body}</p></div></article>)}</div>}
   {tab==="report"&&<div className="safety-form-content"><h2>Report a safety concern</h2><p>Search for the account and submit a report for moderator review.</p><label className="field-label">Nickname<input value={target} onChange={e=>{setTarget(e.target.value);setTargetId("");}} placeholder="Search account nickname"/></label><button className="secondary-button" disabled={target.trim().length<2} onClick={()=>void findTarget()}>Find account</button>{matches.map(p=><button className="list-row" key={p.id} onClick={()=>{setTargetId(p.id);setTarget(p.nickname||"Member");setMatches([]);}}><span>{p.nickname||"Member"}</span>{targetId===p.id?"Selected":"Select"}</button>)}<label className="field-label">Reason<select value={reason} onChange={e=>setReason(e.target.value)}>{["Harassment or bullying","Sexual content","Hate speech or threats","Spam or scam","Underage concern","Impersonation","Sharing private information","Other safety concern"].map(x=><option key={x}>{x}</option>)}</select></label><label className="field-label">Additional context <span>Optional · avoid sensitive personal data</span><textarea rows={4} maxLength={1000} value={details} onChange={e=>setDetails(e.target.value)} placeholder="Describe what happened..."/></label><button className="primary-button full-button" disabled={busy||!targetId} onClick={()=>void submitReport()}><Flag size={16}/> Submit report</button></div>}
   {tab==="blocked"&&<div className="safety-form-content"><h2>Blocked users</h2><p>These blocks are stored on your LoveLink account.</p>{blocked.length?blocked.map(p=><div className="blocked-user-row" key={p.id}><span className="blocked-avatar"><UserRoundX size={17}/></span><div><b>{p.nickname||"Member"}</b></div><button onClick={()=>void unblock(p.id)}>Unblock</button></div>):<div className="safety-empty"><Ban size={24}/><b>No blocked users</b><span>Accounts you block will appear here.</span></div>}</div>}
   {tab==="appeal"&&<div className="safety-form-content"><h2>Account restriction appeal</h2><p>Your appeal is sent to the moderator review queue. Do not include passwords or verification codes.</p><label className="field-label">Why should this restriction be reviewed?<textarea rows={5} maxLength={2000} value={appeal} onChange={e=>setAppeal(e.target.value)} placeholder="Explain the situation and include relevant context..."/></label><button className="primary-button full-button" disabled={busy||!appeal.trim()} onClick={()=>void submitAppeal()}><CircleHelp size={16}/> Submit appeal</button></div>}
   {error&&<p className="form-note" role="alert">{error}</p>}{notice&&<div className="safety-preview-result"><CheckCircle2 size={17}/><span>{notice}</span></div>}
  </section>
 </div>;
}
