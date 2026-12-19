import { useEffect, useState } from "react";
import { ArrowRight, Globe2, Heart, Languages, LoaderCircle, LockKeyhole, Search, ShieldCheck, SlidersHorizontal, Users, X } from "lucide-react";

const countries = ["Any country","Bangladesh","India","United States","United Kingdom","Canada","Australia","Pakistan","Nepal","Sri Lanka","Germany","France","Japan","Brazil","Other"];
const languages = ["Any language","English","Spanish","French","Arabic","Hindi","Bengali","Portuguese","German","Japanese","Korean","Turkish"];
const topics = ["Music","Movies","Gaming","Travel","Books","Technology","Art","Sports","Food","Language learning","Photography","Nature","Fitness","Culture","Science","Pets"];

type Props = { onOpenSafety: () => void };

export default function MatchingPage({ onOpenSafety }: Props) {
  const [preference, setPreference] = useState("Anyone");
  const [country, setCountry] = useState("Any country");
  const [age, setAge] = useState("18–24");
  const [language, setLanguage] = useState("Any language");
  const [safeMode, setSafeMode] = useState(true);
  const [selectedTopics, setSelectedTopics] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("lovelink-matching-preferences");
      const profileRaw = localStorage.getItem("lovelink-profile-preferences");
      const saved = raw ? JSON.parse(raw) as { preference?: string; country?: string; age?: string; language?: string; safeMode?: boolean; selectedTopics?: string[] } : {};
      const profile = profileRaw ? JSON.parse(profileRaw) as { country?: string; ageRange?: string; language?: string; interests?: string[] } : {};
      if (saved.preference) setPreference(saved.preference);
      if (saved.country || profile.country) setCountry(saved.country || profile.country || "Any country");
      if (saved.age || profile.ageRange) setAge(saved.age || profile.ageRange || "18–24");
      if (saved.language || profile.language) setLanguage(saved.language || profile.language || "Any language");
      if (typeof saved.safeMode === "boolean") setSafeMode(saved.safeMode);
      if (Array.isArray(saved.selectedTopics)) setSelectedTopics(saved.selectedTopics.slice(0,8));
      else if (Array.isArray(profile.interests)) setSelectedTopics(profile.interests.slice(0,8));
    } catch { /* Ignore invalid local preferences. */ }
  }, []);

  const save = () => localStorage.setItem("lovelink-matching-preferences", JSON.stringify({ preference, country, age, language, safeMode, selectedTopics }));
  const start = () => { save(); setSearching(true); };
  const cancel = () => setSearching(false);
  const toggleTopic = (topic: string) => setSelectedTopics(current => current.includes(topic) ? current.filter(x => x !== topic) : current.length < 8 ? [...current, topic] : current);

  return <div className="narrow-page matching-page">
    <div className="page-heading"><div className="eyebrow">DISCOVER · ONE CONVERSATION AT A TIME</div><h1>Find your next connection</h1><p>Set a few preferences, then join the discovery queue when you're ready.</p></div>
    {searching ? <section className="panel match-queue">
      <div className="queue-orbit"><span/><span/><Search size={27}/></div>
      <div className="eyebrow">DISCOVERY QUEUE</div><h2>You're ready to meet someone</h2>
      <p>Your preferences have been saved on this device. The live matching service is not connected yet, so no stranger is being searched or matched right now.</p>
      <div className="queue-summary"><span><Users size={16}/> {preference}</span><span><Globe2 size={16}/> {country}</span><span><Languages size={16}/> {language}</span></div>
      <div className="queue-status"><span className="queue-status-dot"/><b>Waiting for matching service</b></div>
      <button className="secondary-button full-button" onClick={cancel}><X size={16}/> Leave queue preview</button>
    </section> : <>
      <section className="panel matching-preferences">
        <div className="matching-panel-heading"><div><span className="matching-heading-icon"><SlidersHorizontal size={18}/></span><div><h2>Your preferences</h2><p>These help shape who appears in discovery.</p></div></div><button className="text-button" onClick={()=>setExpanded(x=>!x)}>{expanded ? "Collapse" : "Edit"}</button></div>
        {expanded && <div className="matching-fields">
          <div className="field-label">I'd like to talk to<div className="choice-row">{["Anyone","Male","Female"].map(x=><button key={x} className={preference===x?"choice active":"choice"} onClick={()=>setPreference(x)}>{x}</button>)}</div><p className="form-note">This is a matching preference, not an identity check or guarantee.</p></div>
          <label className="field-label">Country or region<select value={country} onChange={e=>setCountry(e.target.value)}>{countries.map(x=><option key={x}>{x}</option>)}</select></label>
          <label className="field-label">Age range<select value={age} onChange={e=>setAge(e.target.value)}>{["18–24","25–34","35–44","45–54","55+"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label className="field-label">Conversation language<select value={language} onChange={e=>setLanguage(e.target.value)}>{languages.map(x=><option key={x}>{x}</option>)}</select></label>
          <div className="field-label">Shared interests <span>Up to 8</span><div className="interest-grid">{topics.map(x=><button type="button" key={x} className={selectedTopics.includes(x)?"interest-chip selected":"interest-chip"} onClick={()=>toggleTopic(x)}>{x}</button>)}</div></div>
          <div className="setting-row"><div><b>Safe Mode</b><small>Prioritize safer discovery rules when supported</small></div><button className={safeMode?"toggle on":"toggle"} role="switch" aria-checked={safeMode} onClick={()=>setSafeMode(x=>!x)}><span/></button></div>
        </div>}
      </section>
      <section className="match-privacy-note"><ShieldCheck size={19}/><div><b>Your comfort comes first</b><p>Never share passwords, precise location or financial details with a stranger. You can leave a conversation or report someone at any time.</p><button className="text-button" onClick={onOpenSafety}>Review safety controls <ArrowRight size={14}/></button></div></section>
      <button className="primary-button full-button match-start" onClick={start}><Search size={18}/> Start discovering <ArrowRight size={17}/></button>
      <p className="match-footnote"><LockKeyhole size={13}/> Your preferences are stored locally in this preview. Live matching and filters activate when the matching service is connected.</p>
    </>}
  </div>;
}
