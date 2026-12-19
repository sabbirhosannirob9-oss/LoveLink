import { useState } from "react";
import { AlertTriangle, Ban, CheckCircle2, CircleHelp, Flag, LockKeyhole, ShieldCheck, UserRoundX } from "lucide-react";

type Tab = "guide" | "report" | "blocked" | "appeal";
type BlockedEntry = { id:string; nickname:string; date:string };

export default function SafetyCenterPage() {
  const [tab,setTab] = useState<Tab>("guide");
  const [reason,setReason] = useState("Harassment or bullying");
  const [details,setDetails] = useState("");
  const [reported,setReported] = useState(false);
  const [nickname,setNickname] = useState("");
  const [blocked,setBlocked] = useState<BlockedEntry[]>(() => {
    try { return JSON.parse(localStorage.getItem("lovelink-blocked-users")||"[]") as BlockedEntry[]; } catch { return []; }
  });
  const [appeal,setAppeal] = useState("");
  const [appealState,setAppealState] = useState(false);
  const saveBlocked = (items:BlockedEntry[]) => { setBlocked(items); localStorage.setItem("lovelink-blocked-users",JSON.stringify(items)); };
  const addBlock = () => {
    const name=nickname.trim();
    if(!name) return;
    if(blocked.some(x=>x.nickname.toLowerCase()===name.toLowerCase())) return;
    saveBlocked([{id:Date.now().toString(),nickname:name,date:new Date().toLocaleDateString()},...blocked]);
    setNickname("");
  };

  return <div className="narrow-page safety-center-page">
    <div className="page-heading"><div className="eyebrow">YOU'RE IN CONTROL</div><h1>Safety & privacy</h1><p>Tools and practical guidance to help you stay in control of conversations.</p></div>
    <section className="panel safety-center-panel">
      <div className="safety-tabs" role="tablist" aria-label="Safety center sections">
        {([{id:"guide",label:"Safety guide"},{id:"report",label:"Report"},{id:"blocked",label:"Blocked"},{id:"appeal",label:"Appeal"}] as const).map(item=><button key={item.id} role="tab" aria-selected={tab===item.id} className={tab===item.id?"active":""} onClick={()=>setTab(item.id)}>{item.label}</button>)}
      </div>
      {tab==="guide"&&<div className="safety-guide-content">
        <div className="safety-alert"><AlertTriangle size={18}/><div><b>If you are in immediate danger</b><p>Leave the conversation and contact local emergency services or someone you trust. LoveLink is not an emergency response service.</p></div></div>
        {[{icon:LockKeyhole,title:"Keep personal details private",body:"Never share passwords, verification codes, financial details, your home address or live location with strangers."},{icon:UserRoundX,title:"Leave uncomfortable conversations",body:"You can end a conversation at any time. You do not owe anyone a reply or an explanation."},{icon:Flag,title:"Report harmful behaviour",body:"Choose the closest report reason and include only relevant details. Do not include passwords or sensitive personal information."},{icon:Ban,title:"Block unwanted contact",body:"Blocking should prevent further contact once connected to the account and messaging services."},{icon:ShieldCheck,title:"Understand verification",body:"A camera preview is not identity or age verification. Never rely on an unverified badge as proof of identity."}].map(x=><article className="safety-guide-item" key={x.title}><span><x.icon size={19}/></span><div><b>{x.title}</b><p>{x.body}</p></div></article>)}
      </div>}
      {tab==="report"&&<div className="safety-form-content"><h2>Report a safety concern</h2><p>Choose a reason and add context if useful. This form is a frontend preview; reports are not transmitted to moderators yet.</p><label className="field-label">Reason<select value={reason} onChange={e=>{setReason(e.target.value);setReported(false);}}>{["Harassment or bullying","Sexual content","Hate speech or threats","Spam or scam","Underage concern","Impersonation","Sharing private information","Other safety concern"].map(x=><option key={x}>{x}</option>)}</select></label><label className="field-label">Additional context <span>Optional · avoid sensitive personal data</span><textarea rows={4} maxLength={600} value={details} onChange={e=>{setDetails(e.target.value);setReported(false);}} placeholder="Describe what happened..."/></label><button className="primary-button full-button" onClick={()=>setReported(true)}><Flag size={16}/> Review report preview</button>{reported&&<div className="safety-preview-result"><CheckCircle2 size={17}/><span>Preview prepared for “{reason}”. It has not been submitted or sent to a moderation team.</span></div>}</div>}
      {tab==="blocked"&&<div className="safety-form-content"><h2>Blocked users</h2><p>Manage this device's local block list. It does not yet enforce blocks across accounts or devices.</p><div className="safety-block-add"><input value={nickname} maxLength={40} onChange={e=>setNickname(e.target.value)} placeholder="Nickname or user reference"/><button className="secondary-button" onClick={addBlock} disabled={!nickname.trim()}>Add block</button></div>{blocked.length===0?<div className="safety-empty"><Ban size={24}/><b>No users blocked on this device</b><span>Users you add here will appear in this list.</span></div>:blocked.map(item=><div className="blocked-user-row" key={item.id}><span className="blocked-avatar"><UserRoundX size={17}/></span><div><b>{item.nickname}</b><small>Added {item.date}</small></div><button onClick={()=>saveBlocked(blocked.filter(x=>x.id!==item.id))}>Unblock</button></div>)}</div>}
      {tab==="appeal"&&<div className="safety-form-content"><h2>Account restriction appeal</h2><p>If your account is restricted, you can prepare an appeal here. The appeal service and case review are not connected yet.</p><label className="field-label">Why should this restriction be reviewed?<textarea rows={5} maxLength={1000} value={appeal} onChange={e=>{setAppeal(e.target.value);setAppealState(false);}} placeholder="Explain the situation and include any relevant context..."/></label><button className="primary-button full-button" disabled={!appeal.trim()} onClick={()=>setAppealState(true)}><CircleHelp size={16}/> Prepare appeal preview</button>{appealState&&<div className="safety-preview-result"><CheckCircle2 size={17}/><span>Your appeal draft is ready locally. It has not been sent and no case has been opened.</span></div>}</div>}
    </section>
    <p className="safety-disclaimer">Reporting, enforcement, account restrictions and appeals require a connected moderation backend and human review process. This interface does not make moderation decisions.</p>
  </div>;
}
