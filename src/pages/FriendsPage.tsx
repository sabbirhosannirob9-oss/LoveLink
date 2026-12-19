import { useState } from "react";
import { ArrowRight, BadgeCheck, Bell, Check, ChevronRight, Heart, LockKeyhole, Search, ShieldCheck, Star, UserRound, Users, X } from "lucide-react";

type Tab = "friends" | "requests" | "badges";
export default function FriendsPage({ initialTab="friends", onFindPeople }: { initialTab?:Tab; onFindPeople:()=>void }) {
 const [tab,setTab]=useState<Tab>(initialTab);
 const [query,setQuery]=useState("");
 const tabs:[Tab,string,typeof Users][]=[["friends","Friends",Users],["requests","Requests",Bell],["badges","Badges",BadgeCheck]];
 const badges=[
  {name:"First Hello",detail:"Complete your first real conversation.",icon:Heart},
  {name:"Good Listener",detail:"Receive positive feedback from other members.",icon:Users},
  {name:"Profile Complete",detail:"Complete all required profile details.",icon:UserRound},
  {name:"Safety First",detail:"Complete the safety and privacy guide.",icon:ShieldCheck},
  {name:"Community Star",detail:"Build a consistent record of respectful participation.",icon:Star}
 ];
 return <div className="narrow-page friends-page">
  <div className="page-heading"><div className="eyebrow">YOUR CONNECTIONS</div><h1>{tab==="friends"?"Friends":tab==="requests"?"Friend requests":"Profile badges"}</h1><p>{tab==="friends"?"People you choose to keep in touch with.":tab==="requests"?"Review incoming requests and choose who can connect.":"Badges are earned through real actions, never assigned as decoration."}</p></div>
  <section className="panel friends-panel">
   <div className="friends-tabs">{tabs.map(([id,label,Icon])=><button key={id} className={tab===id?"active":""} onClick={()=>setTab(id)}><Icon size={16}/>{label}</button>)}</div>
   {tab==="friends"&&<><label className="friends-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search your friends"/></label><div className="friends-empty"><span className="friends-empty-icon"><Users size={27}/></span><h3>{query?"No matching friends":"Your circle starts here"}</h3><p>{query?"Try another name or clear your search.":"When you accept a friend request, that person will appear here. You stay in control of every connection."}</p><button className="primary-button" onClick={onFindPeople}>Find people <ArrowRight size={16}/></button></div></>}
   {tab==="requests"&&<div className="friends-empty"><span className="friends-empty-icon"><Bell size={27}/></span><h3>No pending requests</h3><p>New friend requests will appear here. You can accept or decline each request before anyone is added to your friends.</p><button className="secondary-button" onClick={onFindPeople}>Discover people <ArrowRight size={16}/></button></div>}
   {tab==="badges"&&<div className="badge-collection"><div className="badge-intro"><LockKeyhole size={16}/><span>Badges unlock only after the matching requirement is verified by the service.</span></div>{badges.map(({name,detail,icon:Icon})=><article className="badge-item" key={name}><span className="badge-item-icon"><Icon size={20}/></span><div><b>{name}</b><p>{detail}</p><small>Not earned yet</small></div><LockKeyhole size={15} className="badge-lock"/></article>)}</div>}
  </section>
 </div>;
}