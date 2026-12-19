import { useEffect, useState } from "react";
import { Check, Clock3, Coins, Gift, Heart, History, LockKeyhole, Sparkles, Star, Wallet, Zap } from "lucide-react";
import { supabase } from "../lib/supabase";

type Tab="wallet"|"gifts"|"missions"|"history";
type Mission={id:string;code:string;title:string;description:string;reward_coins:number;target_count:number;progress:number;completed_at:string|null;claimed_at:string|null};
type GiftItem={id:string;name:string;coin_price:number;svg_key:string};
export default function RewardsHubPage({userId,chatId}:{userId?:string;chatId?:string|null}){
 const [tab,setTab]=useState<Tab>("wallet");
 const [balance,setBalance]=useState(0);
 const [transactions,setTransactions]=useState<any[]>([]);
 const [missions,setMissions]=useState<Mission[]>([]);
 const [gifts,setGifts]=useState<GiftItem[]>([]);
 const [selected,setSelected]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const load=async()=>{
  if(!supabase||!userId){setError("Sign in to use your wallet and rewards.");return;}
  await supabase.rpc("record_daily_visit");
  const [{data:profile,error:pe},{data:tx,error:te},{data:catalog,error:ge},{data:catalogMissions,error:me},{data:progress,error:ue}]=await Promise.all([
   supabase.from("profiles").select("coins").eq("id",userId).single(),
   supabase.from("coin_transactions").select("id,amount,reason,created_at").eq("user_id",userId).order("created_at",{ascending:false}).limit(50),
   supabase.from("gifts").select("id,name,coin_price,svg_key").eq("active",true).order("coin_price"),
   supabase.from("missions").select("id,code,title,description,reward_coins,target_count").eq("active",true).order("created_at"),
   supabase.from("user_missions").select("mission_id,progress,completed_at,claimed_at").eq("user_id",userId)
  ]);
  if(pe||te||ge||me||ue){setError(pe?.message||te?.message||ge?.message||me?.message||ue?.message||"Could not load rewards.");return;}
  setBalance(profile?.coins||0);setTransactions(tx||[]);setGifts(catalog||[]);
  const byId=new Map((progress||[]).map((x:any)=>[x.mission_id,x]));
  setMissions((catalogMissions||[]).map((m:any)=>({...m,...(byId.get(m.id)||{progress:0,completed_at:null,claimed_at:null})})));
 };
 useEffect(()=>{void load();},[userId]);
 const claim=async(id:string)=>{
  if(!supabase)return;setBusy(true);setError("");const {data,error:e}=await supabase.rpc("claim_mission",{p_mission_id:id});setBusy(false);
  if(e){setError(e.message);return;}setNotice("Mission reward claimed: "+data+" coins.");void load();
 };
 const sendGift=async()=>{
  if(!supabase||!userId||!chatId){setError("Open a live conversation before sending a gift.");return;}
  const {data:members,error:e}=await supabase.from("chat_members").select("user_id").eq("chat_id",chatId).is("left_at",null);
  if(e){setError(e.message);return;}const receiver=(members||[]).find(x=>x.user_id!==userId)?.user_id;
  if(!receiver){setError("The other participant could not be found.");return;}
  if(!selected){setError("Choose a gift first.");return;}
  setBusy(true);const {error:giftError}=await supabase.rpc("send_gift",{p_chat_id:chatId,p_receiver_id:receiver,p_gift_id:selected});setBusy(false);
  if(giftError){setError(giftError.message);return;}setNotice("Gift sent successfully.");void load();
 };
 const chosen=gifts.find(g=>g.id===selected);
 return <div className="narrow-page rewards-hub-page">
  <div className="page-heading"><div className="eyebrow">REWARDS & GOOD MOMENTS</div><h1>Wallet & rewards</h1><p>Your account-backed coin balance, gifts and mission rewards.</p></div>
  <section className="panel rewards-hub-panel">
   <div className="wallet-overview"><div className="wallet-topline"><span><Wallet size={16}/> LoveLink wallet</span><span className="wallet-lock"><LockKeyhole size={12}/> Secure balance</span></div><div className="wallet-balance"><strong>{balance.toLocaleString()}</strong><span>coins</span></div><p>Wallet changes are recorded by trusted database functions.</p><div className="wallet-actions"><button onClick={()=>setTab("gifts")}><Gift size={15}/> Browse gifts</button><button onClick={()=>setTab("missions")}><Zap size={15}/> View missions</button></div></div>
   <div className="rewards-tabs" role="tablist" aria-label="Rewards sections">{([{id:"wallet",label:"Wallet",icon:Wallet},{id:"gifts",label:"Gifts",icon:Gift},{id:"missions",label:"Missions",icon:Zap},{id:"history",label:"History",icon:History}] as const).map(x=><button key={x.id} role="tab" aria-selected={tab===x.id} className={tab===x.id?"active":""} onClick={()=>setTab(x.id)}><x.icon size={14}/>{x.label}</button>)}</div>
   {tab==="wallet"&&<div className="rewards-tab-content"><h2>Coin wallet</h2><div className="wallet-info-row"><span><Coins size={17}/> Available balance</span><b>{balance} coins</b></div><div className="wallet-info-row"><span><History size={17}/> Recorded transactions</span><b>{transactions.length}</b></div><p className="rewards-footnote">Paid coin top-ups are not enabled; no payment provider is connected.</p></div>}
   {tab==="gifts"&&<div className="rewards-tab-content"><div className="rewards-section-head"><div><h2>Gift collection</h2><p>Choose a gift to send in your active conversation.</p></div><span className="coin-mini"><Coins size={13}/> {balance}</span></div><div className="gift-catalog-grid">{gifts.map(g=><button key={g.id} className={selected===g.id?"gift-catalog-card selected":"gift-catalog-card"} onClick={()=>setSelected(g.id)}><span className={"gift-art gift-"+g.svg_key}>{g.svg_key==="heart"?<Heart size={25} fill="currentColor"/>:g.svg_key==="star"?<Star size={25} fill="currentColor"/>:<Sparkles size={25}/>}</span><b>{g.name}</b><small>{g.coin_price} coins</small></button>)}</div>{chosen&&<div className="gift-selection"><div><b>{chosen.name}</b><p>{chosen.coin_price} coins · sent through your active chat</p></div><button className="primary-button" disabled={busy||balance<chosen.coin_price||!chatId} onClick={()=>void sendGift()}>{busy?"Sending…":"Send gift"}</button></div>}<p className="rewards-footnote">{!chatId?"Start a live conversation to send gifts.":"Gift costs and balance are checked atomically on the server."}</p></div>}
   {tab==="missions"&&<div className="rewards-tab-content"><h2>Available missions</h2><p>Progress and reward claims are stored in your account.</p><div className="mission-list">{missions.map(m=><div className="mission-card" key={m.id}><span className={m.completed_at?"mission-check done":"mission-check"}>{m.completed_at?<Check size={15}/>:null}</span><div className="mission-copy"><b>{m.title}</b><span>{m.description}</span><small>{m.progress}/{m.target_count} complete</small></div><span className="mission-reward"><Coins size={12}/>{m.reward_coins}</span><button className="secondary-button" disabled={busy||!m.completed_at||!!m.claimed_at} onClick={()=>void claim(m.id)}>{m.claimed_at?"Claimed":m.completed_at?"Claim":"In progress"}</button></div>)}</div></div>}
   {tab==="history"&&<div className="rewards-tab-content"><h2>Reward history</h2>{transactions.length?transactions.map(t=><div className="wallet-info-row" key={t.id}><span><Clock3 size={16}/>{t.reason.replaceAll("_"," ")}</span><b>{t.amount>0?"+":""}{t.amount} coins</b><small>{new Date(t.created_at).toLocaleString()}</small></div>):<div className="rewards-empty"><Clock3 size={25}/><b>No transactions yet</b><span>Your coin activity will appear here.</span></div>}</div>}
   {error&&<p className="form-note" role="alert">{error}</p>}{notice&&<p className="rewards-inline-note"><Check size={15}/>{notice}</p>}
  </section>
 </div>;
}
