import { useEffect, useState } from "react";
import { ArrowRight, BadgeCheck, Bell, Check, Heart, LockKeyhole, Search, ShieldCheck, Star, UserRound, Users, X } from "lucide-react";
import { supabase } from "../lib/supabase";

type Tab="friends"|"requests"|"badges";
type Person={id:string;nickname:string|null;bio:string|null;verification_status:string};
type Request={id:string;sender_id:string;receiver_id:string;chat_id:string|null;status:string;created_at:string};
export default function FriendsPage({initialTab="friends",onFindPeople,userId}:{initialTab?:Tab;onFindPeople:()=>void;userId?:string}) {
 const [tab,setTab]=useState<Tab>(initialTab);
 const [query,setQuery]=useState("");
 const [people,setPeople]=useState<Person[]>([]);
 const [friends,setFriends]=useState<Person[]>([]);
 const [requests,setRequests]=useState<Request[]>([]);
 const [names,setNames]=useState<Record<string,Person>>({});
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const badges=[{name:"First Hello",detail:"Complete your first real conversation.",icon:Heart},{name:"Good Listener",detail:"Receive positive feedback from other members.",icon:Users},{name:"Profile Complete",detail:"Complete all required profile details.",icon:UserRound},{name:"Safety First",detail:"Complete the safety and privacy guide.",icon:ShieldCheck},{name:"Community Star",detail:"Build a consistent record of respectful participation.",icon:Star}];
 const load=async()=>{
  if(!supabase||!userId){setError("Sign in to view account connections.");return;}
  setBusy(true);setError("");
  const [{data:links,error:e1},{data:req,error:e2}]=await Promise.all([
   supabase.from("friendships").select("user_low,user_high").or("user_low.eq."+userId+",user_high.eq."+userId),
   supabase.from("friend_requests").select("id,sender_id,receiver_id,chat_id,status,created_at").or("sender_id.eq."+userId+",receiver_id.eq."+userId).order("created_at",{ascending:false}).limit(100)
  ]);
  if(e1||e2){setError(e1?.message||e2?.message||"Could not load connections.");setBusy(false);return;}
  const ids=[...new Set([...(links||[]).map((x:any)=>x.user_low===userId?x.user_high:x.user_low),...(req||[]).flatMap((x:any)=>[x.sender_id,x.receiver_id])])].filter(x=>x!==userId);
  const {data:profiles,error:pe}=ids.length?await supabase.from("profiles").select("id,nickname,bio,verification_status").in("id",ids):{data:[],error:null};
  if(pe){setError(pe.message);setBusy(false);return;}
  const map=Object.fromEntries((profiles||[]).map((p:any)=>[p.id,p]));
  setNames(map);setFriends((links||[]).map((x:any)=>map[x.user_low===userId?x.user_high:x.user_low]).filter(Boolean));
  setRequests((req||[]).filter((x:any)=>x.status==="pending"&&x.receiver_id===userId));setBusy(false);
 };
 useEffect(()=>{void load();},[userId]);
 const search=async()=>{
  if(!supabase||!userId){setError("Sign in to find people.");return;}
  const term=query.trim();if(term.length<2){setPeople([]);return;}
  const {data,error:e}=await supabase.from("profiles").select("id,nickname,bio,verification_status").ilike("nickname","%"+term+"%").neq("id",userId).eq("private_profile",false).limit(20);
  if(e){setError(e.message);return;}setPeople((data||[]) as Person[]);
 };
 const sendRequest=async(id:string)=>{
  if(!supabase||!userId)return;
  const {error:e}=await supabase.from("friend_requests").insert({sender_id:userId,receiver_id:id,status:"pending"});
  if(e){setError(e.code==="23505"?"A request already exists.":e.message);return;}
  setPeople(current=>current.filter(x=>x.id!==id));setNotice("Friend request sent.");void load();
 };
 const respond=async(id:string,accept:boolean)=>{
  if(!supabase)return;
  const {error:e}=accept?await supabase.rpc("accept_friend_request",{p_request_id:id}):await supabase.from("friend_requests").update({status:"rejected",responded_at:new Date().toISOString()}).eq("id",id).eq("receiver_id",userId);
  if(e){setError(e.message);return;}setNotice(accept?"Friend request accepted.":"Friend request declined.");void load();
 };
 return <div className="narrow-page friends-page">
  <div className="page-heading"><div className="eyebrow">YOUR CONNECTIONS</div><h1>{tab==="friends"?"Friends":tab==="requests"?"Friend requests":"Profile badges"}</h1><p>{tab==="friends"?"People you choose to keep in touch with.":tab==="requests"?"Review incoming requests and choose who can connect.":"Badges are earned through real actions, never assigned as decoration."}</p></div>
  <section className="panel friends-panel">
   <div className="friends-tabs">{([["friends","Friends",Users],["requests","Requests",Bell],["badges","Badges",BadgeCheck]] as const).map(([id,label,Icon])=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}><Icon size={16}/>{label}</button>)}</div>
   {tab==="friends"&&<><label className="friends-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==="Enter")void search();}} placeholder="Search public nicknames"/></label><button className="secondary-button" onClick={()=>void search()} disabled={query.trim().length<2}>Search people</button>{busy&&<p>Loading connections…</p>}{friends.length>0&&friends.map(p=><div className="blocked-user-row" key={p.id}><span className="blocked-avatar"><UserRound size={17}/></span><div><b>{p.nickname||"Member"}</b><small>{p.bio||"LoveLink member"}</small></div><BadgeCheck size={16}/></div>)}{people.map(p=><div className="blocked-user-row" key={p.id}><span className="blocked-avatar"><UserRound size={17}/></span><div><b>{p.nickname||"Member"}</b><small>{p.bio||"LoveLink member"}</small></div><button onClick={()=>void sendRequest(p.id)}>Add friend</button></div>)}{!friends.length&&!people.length&&!busy&&<div className="friends-empty"><span className="friends-empty-icon"><Users size={27}/></span><h3>{query?"Search for a nickname":"Your circle starts here"}</h3><p>Search public profiles and send a friend request. Both people stay in control of the connection.</p><button className="primary-button" onClick={onFindPeople}>Find people <ArrowRight size={16}/></button></div>}</>}
   {tab==="requests"&&(requests.length?requests.map(r=><div className="blocked-user-row" key={r.id}><span className="blocked-avatar"><UserRound size={17}/></span><div><b>{names[r.sender_id]?.nickname||"LoveLink member"}</b><small>Wants to connect with you</small></div><button onClick={()=>void respond(r.id,true)}><Check size={14}/> Accept</button><button onClick={()=>void respond(r.id,false)}><X size={14}/> Decline</button></div>):<div className="friends-empty"><span className="friends-empty-icon"><Bell size={27}/></span><h3>No pending requests</h3><p>New friend requests will appear here.</p></div>)}
   {tab==="badges"&&<div className="badge-collection"><div className="badge-intro"><LockKeyhole size={16}/><span>Badges unlock only after the matching requirement is verified by the service.</span></div>{badges.map(({name,detail,icon:Icon})=><article className="badge-item" key={name}><span className="badge-item-icon"><Icon size={20}/></span><div><b>{name}</b><p>{detail}</p><small>Not earned yet</small></div><LockKeyhole size={15} className="badge-lock"/></article>)}</div>}
   {error&&<p className="form-note" role="alert">{error}</p>}{notice&&<p className="form-note">{notice}</p>}
  </section>
 </div>;
}
