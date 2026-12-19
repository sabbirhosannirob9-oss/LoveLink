import { useEffect, useRef, useState } from "react";
import { ArrowRight, Globe2, Languages, LoaderCircle, LockKeyhole, Search, ShieldCheck, SlidersHorizontal, Users, X } from "lucide-react";
import { supabase } from "../lib/supabase";

const countries = ["Any country","Bangladesh","India","United States","United Kingdom","Canada","Australia","Pakistan","Nepal","Sri Lanka","Germany","France","Japan","Brazil","Other"];
const countryCodes: Record<string,string> = { Bangladesh:"BD",India:"IN","United States":"US","United Kingdom":"GB",Canada:"CA",Australia:"AU",Pakistan:"PK",Nepal:"NP","Sri Lanka":"LK",Germany:"DE",France:"FR",Japan:"JP",Brazil:"BR" };
const languages = ["Any language","English","Spanish","French","Arabic","Hindi","Bengali","Portuguese","German","Japanese","Korean","Turkish"];
const languageCodes: Record<string,string> = {"Any language":"any",English:"en",Spanish:"es",French:"fr",Arabic:"ar",Hindi:"hi",Bengali:"bn",Portuguese:"pt",German:"de",Japanese:"ja",Korean:"ko",Turkish:"tr"};
const topics = ["Music","Movies","Gaming","Travel","Books","Technology","Art","Sports","Food","Language learning","Photography","Nature","Fitness","Culture","Science","Pets"];
type Props = { onOpenSafety: () => void; onMatched: (chatId: string) => void };

export default function MatchingPage({ onOpenSafety, onMatched }: Props) {
  const [preference,setPreference]=useState("Anyone");
  const [country,setCountry]=useState("Any country");
  const [age,setAge]=useState("18–24");
  const [language,setLanguage]=useState("Any language");
  const [safeMode,setSafeMode]=useState(true);
  const [selectedTopics,setSelectedTopics]=useState<string[]>([]);
  const [searching,setSearching]=useState(false);
  const [expanded,setExpanded]=useState(true);
  const [status,setStatus]=useState("Preparing your secure queue…");
  const [error,setError]=useState("");
  const [matchedChat,setMatchedChat]=useState<string|null>(null);
  const timer=useRef<number|null>(null);
  const active=useRef(false);

  useEffect(()=>{
    try {
      const raw=localStorage.getItem("lovelink-matching-preferences");
      const profileRaw=localStorage.getItem("lovelink-profile-preferences");
      const saved=raw?JSON.parse(raw) as {preference?:string;country?:string;age?:string;language?:string;safeMode?:boolean;selectedTopics?:string[]}:{};
      const profile=profileRaw?JSON.parse(profileRaw) as {country?:string;ageRange?:string;language?:string;interests?:string[]}:{};
      if(saved.preference)setPreference(saved.preference);
      if(saved.country||profile.country)setCountry(saved.country||profile.country||"Any country");
      if(saved.age||profile.ageRange)setAge(saved.age||profile.ageRange||"18–24");
      if(saved.language||profile.language)setLanguage(saved.language||profile.language||"Any language");
      if(typeof saved.safeMode==="boolean")setSafeMode(saved.safeMode);
      if(Array.isArray(saved.selectedTopics))setSelectedTopics(saved.selectedTopics.slice(0,8));
      else if(Array.isArray(profile.interests))setSelectedTopics(profile.interests.slice(0,8));
    } catch { /* Ignore invalid local preferences. */ }
    return ()=>{active.current=false;if(timer.current!==null)window.clearTimeout(timer.current);};
  },[]);

  const saveLocal=()=>localStorage.setItem("lovelink-matching-preferences",JSON.stringify({preference,country,age,language,safeMode,selectedTopics}));
  const poll=async()=>{
    if(!active.current||!supabase)return;
    const {data,error:rpcError}=await supabase.rpc("try_matchmaking");
    if(!active.current)return;
    if(rpcError){setError(rpcError.message);setStatus("Matching stopped");active.current=false;return;}
    if(data){setMatchedChat(String(data));setStatus("A conversation has been created. Opening Messages…");active.current=false;onMatched(String(data));return;}
    setStatus("Searching for a compatible person…");
    timer.current=window.setTimeout(()=>{void poll();},2200);
  };
  const start=async()=>{
    setError("");setMatchedChat(null);saveLocal();
    if(!supabase){setError("Supabase is not configured. Matching cannot start.");return;}
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(authError||!user){setError("Sign in before joining the live matching queue.");return;}
    setSearching(true);setStatus("Saving your matching preferences…");
    const countryCode=countryCodes[country]??null;
    const ageFilter:Record<string,string>={"18–24":"18-22","25–34":"23-27","35–44":"28-35","45–54":"36+","55+":"36+"};
    const languageCode=languageCodes[language]??"any";
    const {error:profileError}=await supabase.from("profiles").update({country_code:countryCode,language_code:languageCode}).eq("id",user.id);
    if(profileError){setSearching(false);setError(profileError.message);return;}
    const {error:prefError}=await supabase.from("user_preferences").upsert({
      user_id:user.id,talk_preference:preference.toLowerCase(),
      country_filter:countryCode,age_filter:ageFilter[age]??"any",
      interests:selectedTopics,safe_mode:safeMode
    },{onConflict:"user_id"});
    if(prefError){setSearching(false);setError(prefError.message);return;}
    const {error:queueError}=await supabase.rpc("join_matching_queue");
    if(queueError){setSearching(false);setError(queueError.message);return;}
    active.current=true;setStatus("Searching for a compatible person…");
    await poll();
  };
  const cancel=async()=>{
    active.current=false;if(timer.current!==null)window.clearTimeout(timer.current);
    if(supabase)await supabase.rpc("leave_matching_queue");
    setSearching(false);setMatchedChat(null);setStatus("You left the matching queue.");
  };
  const toggleTopic=(topic:string)=>setSelectedTopics(current=>current.includes(topic)?current.filter(x=>x!==topic):current.length<8?[...current,topic]:current);

  return <div className="narrow-page matching-page">
    <div className="page-heading"><div className="eyebrow">DISCOVER · ONE CONVERSATION AT A TIME</div><h1>Find your next connection</h1><p>Set your preferences and join the live discovery queue.</p></div>
    {searching?<section className="panel match-queue">
      <div className="queue-orbit">{matchedChat?<Users size={27}/>:<><span/><span/><Search size={27}/></>}</div>
      <div className="eyebrow">LIVE DISCOVERY QUEUE</div><h2>{matchedChat?"You're connected":"Finding your next connection"}</h2>
      <p>{status}</p>
      <div className="queue-summary"><span><Users size={16}/>{preference}</span><span><Globe2 size={16}/>{country}</span><span><Languages size={16}/>{language}</span></div>
      {!matchedChat&&<div className="queue-status"><span className="queue-status-dot"/><b>Searching securely</b></div>}
      {matchedChat&&<div className="queue-status"><span className="queue-status-dot"/><b>Match created · Chat ID {matchedChat.slice(0,8)}</b></div>}
      <button className="secondary-button full-button" onClick={cancel}><X size={16}/> {matchedChat?"Close match status":"Leave queue"}</button>
    </section>:<>
      <section className="panel matching-preferences">
        <div className="matching-panel-heading"><div><span className="matching-heading-icon"><SlidersHorizontal size={18}/></span><div><h2>Your preferences</h2><p>Used by the live matching queue.</p></div></div><button className="text-button" onClick={()=>setExpanded(x=>!x)}>{expanded?"Collapse":"Edit"}</button></div>
        {expanded&&<div className="matching-fields">
          <div className="field-label">I'd like to talk to<div className="choice-row">{["Anyone","Male","Female"].map(x=><button key={x} className={preference===x?"choice active":"choice"} onClick={()=>setPreference(x)}>{x}</button>)}</div><p className="form-note">Gender-based matching is not enforced until profiles have a verified matching attribute.</p></div>
          <label className="field-label">Country or region<select value={country} onChange={e=>setCountry(e.target.value)}>{countries.map(x=><option key={x}>{x}</option>)}</select></label>
          <label className="field-label">Age range<select value={age} onChange={e=>setAge(e.target.value)}>{["18–24","25–34","35–44","45–54","55+"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label className="field-label">Conversation language<select value={language} onChange={e=>setLanguage(e.target.value)}>{languages.map(x=><option key={x}>{x}</option>)}</select></label>
          <div className="field-label">Shared interests <span>Up to 8</span><div className="interest-grid">{topics.map(x=><button type="button" key={x} className={selectedTopics.includes(x)?"interest-chip selected":"interest-chip"} onClick={()=>toggleTopic(x)}>{x}</button>)}</div></div>
          <div className="setting-row"><div><b>Safe Mode</b><small>Prioritize safer discovery rules when supported</small></div><button className={safeMode?"toggle on":"toggle"} role="switch" aria-checked={safeMode} onClick={()=>setSafeMode(x=>!x)}><span/></button></div>
        </div>}
      </section>
      <section className="match-privacy-note"><ShieldCheck size={19}/><div><b>Your comfort comes first</b><p>Never share passwords, precise location or financial details with a stranger. You can leave a conversation or report someone at any time.</p><button className="text-button" onClick={onOpenSafety}>Review safety controls <ArrowRight size={14}/></button></div></section>
      {error&&<p className="form-note" role="alert">{error}</p>}
      <button className="primary-button full-button match-start" onClick={()=>void start()}><Search size={18}/> Start discovering <ArrowRight size={17}/></button>
      <p className="match-footnote"><LockKeyhole size={13}/> Live queue uses your signed-in account. A match is created only when another compatible user is waiting.</p>
    </>}
  </div>;
}
