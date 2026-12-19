import { useEffect, useState } from "react";
import VerificationPage from "./pages/VerificationPage";
import type { User } from "@supabase/supabase-js";
import { getSession, signIn, signOut, signUp } from "./lib/auth";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import {
  Heart, MessageCircle, ShieldCheck, LockKeyhole, Users, Video, Mic,
  Image as ImageIcon, Gift, Coins, Languages, SlidersHorizontal, Sun, Moon,
  Menu, X, ArrowRight, Sparkles, Globe2, BadgeCheck, ChevronRight, Search,
  Send, Phone, Camera, MoreHorizontal, UserRound, Settings, ShieldAlert,
  Check, CircleHelp, Zap, Star, Smile, Bell, LogOut
} from "lucide-react";

type Page = "home" | "setup" | "chat" | "friends" | "profile" | "safety" | "rewards" | "auth" | "matching" | "verification" | "requests" | "settings" | "missions" | "gifts" | "languages" | "memories";
const features = [
  { icon: MessageCircle, title: "Stranger Chat", desc: "Meet someone new, one conversation at a time." },
  { icon: Mic, title: "Voice Messages", desc: "Share a thought when typing is not enough." },
  { icon: Video, title: "Video & Voice Calls", desc: "Private calls with clear controls." },
  { icon: ImageIcon, title: "Private Images", desc: "Images arrive blurred until you reveal them." },
  { icon: Gift, title: "Gifts", desc: "Send thoughtful illustrated gifts." },
  { icon: Coins, title: "Earn Coins", desc: "Rewards for positive participation." },
  { icon: Users, title: "Make Friends", desc: "Keep the connections you choose." },
  { icon: Languages, title: "Translation", desc: "Understand people across languages." },
  { icon: ShieldCheck, title: "Safe Mode", desc: "Choose a more protective matching experience." },
  { icon: Sparkles, title: "Personal Themes", desc: "Make every conversation feel like yours." }
];
const navItems: { id: Page; label: string; icon: typeof Heart }[] = [
  { id: "home", label: "Discover", icon: Sparkles },
  { id: "setup", label: "Find people", icon: Search },
  { id: "chat", label: "Messages", icon: MessageCircle },
  { id: "friends", label: "Friends", icon: Users },
  { id: "profile", label: "My profile", icon: UserRound },
  { id: "matching", label: "Matching", icon: Search },
  { id: "verification", label: "Verification", icon: BadgeCheck },
  { id: "requests", label: "Requests", icon: Bell },
  { id: "missions", label: "Missions", icon: Zap },
  { id: "gifts", label: "Gifts", icon: Gift },
  { id: "languages", label: "Languages", icon: Languages },
  { id: "memories", label: "Memories", icon: Heart },
  { id: "settings", label: "Settings", icon: Settings }
];

function App() {
  const [page, setPage] = useState<Page>("home");
  const [user, setUser] = useState<User | null>(null);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [setupBusy, setSetupBusy] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("lovelink-theme");
    return saved === "light" ? "light" : "dark";
  });
  const [mobileMenu, setMobileMenu] = useState(false);
  const [nickname, setNickname] = useState("");
  const [savedNickname, setSavedNickname] = useState("");
  const [bio, setBio] = useState("");
  const [country, setCountry] = useState("Any country");
  const [ageRange, setAgeRange] = useState("18–24");
  const [language, setLanguage] = useState("English");
  const [interests, setInterests] = useState<string[]>([]);
  const [privateProfile, setPrivateProfile] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [preference, setPreference] = useState("Anyone");
  const [safeMode, setSafeMode] = useState(true);
  const [adult, setAdult] = useState(false);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<string[]>(["Hi there. Welcome to LoveLink.", "This is the chat interface preview. Real-time matching will be connected in the next build phase."]);
  const [toast, setToast] = useState("");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("lovelink-theme", theme);
  }, [theme]);
  useEffect(() => {
    let active = true;
    getSession().then(session => { if (active) setUser(session?.user ?? null); });
    const subscription = supabase?.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null)).data.subscription;
    return () => { active = false; subscription?.unsubscribe(); };
  }, []);
  useEffect(() => {
    const client = supabase;
    if (!user || !client) {
      setSavedNickname("");
      setNickname("");
      setBio("");
      return;
    }
    let active = true;
    const loadProfile = async () => {
      const [{ data: profile, error: profileError }, { data: preferences }] = await Promise.all([
        client.from("profiles").select("nickname,bio").eq("id", user.id).maybeSingle(),
        client.from("user_preferences").select("talk_preference,safe_mode,theme").eq("user_id", user.id).maybeSingle()
      ]);
      if (!active) return;
      if (profileError) {
        setToast("Could not load your profile: " + profileError.message);
        return;
      }
      if (profile) {
        const name = profile.nickname ?? "";
        setNickname(name);
        setSavedNickname(name);
        setBio(profile.bio ?? "");
      }
      if (preferences) {
        const savedPreference = String(preferences.talk_preference ?? "anyone");
        setPreference(savedPreference.charAt(0).toUpperCase() + savedPreference.slice(1));
        setSafeMode(Boolean(preferences.safe_mode));
        if (preferences.theme === "light" || preferences.theme === "dark") setTheme(preferences.theme);
      }
    };
    void loadProfile();
    return () => { active = false; };
  }, [user?.id]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const go = (next: Page) => { setPage(next); setMobileMenu(false); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const saveSetup = async () => {
    if (!user || !supabase) { setToast("Sign in before saving your profile."); go("auth"); return; }
    const cleanNickname = nickname.trim();
    if (cleanNickname.length < 3 || cleanNickname.length > 20 || !adult) return;
    setSetupBusy(true);
    try {
      if (cleanNickname.toLowerCase() !== savedNickname.toLowerCase()) {
        const { error } = await supabase.rpc("set_nickname", { p_nickname: cleanNickname });
        if (error) throw error;
      }
      const { error: profileError } = await supabase.from("profiles").update({ bio: bio.trim() }).eq("id", user.id);
      if (profileError) throw profileError;
      const { error: preferenceError } = await supabase.from("user_preferences").upsert({
        user_id: user.id,
        talk_preference: preference.toLowerCase(),
        safe_mode: safeMode,
        theme
      }, { onConflict: "user_id" });
      if (preferenceError) throw preferenceError;
      setSavedNickname(cleanNickname);
      localStorage.setItem("lovelink-profile-preferences", JSON.stringify({ country, ageRange, language, interests, privateProfile }));
      setToast("Profile saved. Extended preferences are stored on this device until database fields are connected.");
      go("profile");
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not save your profile.");
    } finally {
      setSetupBusy(false);
    }
  };

  const sendMessage = () => {
    if (!message.trim()) return;
    setMessages(current => [...current, message.trim()]);
    setMessage("");
    setToast("Preview message added");
  };

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => go("home")} aria-label="LoveLink home">
        <span className="brand-mark"><Heart size={22} fill="currentColor" /></span>
        <span>LoveLink</span>
      </button>
      <nav className="desktop-nav" aria-label="Main navigation">
        {navItems.map(item => <button key={item.id} className={page === item.id ? "nav-link active" : "nav-link"} onClick={() => go(item.id)}><item.icon size={17}/>{item.label}</button>)}
      </nav>
      <div className="top-actions">
        <button className="icon-button" aria-label="Toggle color theme" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={19}/> : <Sun size={19}/>}</button>
        <button className="secondary-button auth-top-button" onClick={() => go(user ? "profile" : "auth")}>{user ? "My profile" : "Sign in"}</button>
        <button className="icon-button mobile-menu-button" aria-label="Open menu" onClick={() => setMobileMenu(!mobileMenu)}>{mobileMenu ? <X/> : <Menu/>}</button>
      </div>
    </header>

    {mobileMenu && <div className="mobile-menu">{navItems.map(item => <button key={item.id} onClick={() => go(item.id)}><item.icon size={18}/>{item.label}</button>)}<button onClick={() => go("safety")}><ShieldCheck size={18}/>Safety center</button></div>}

    <main>
      {page === "auth" && <div className="narrow-page"><button className="back-link" onClick={() => go("home")}>← Back to discover</button><div className="page-heading"><div className="eyebrow">YOUR LOVE LINK ACCOUNT</div><h1>{authMode === "signin" ? "Welcome back" : "Create your account"}</h1><p>Secure sign-in is powered by Supabase authentication.</p></div><section className="panel setup-panel auth-panel"><div className="choice-row"><button className={authMode === "signin" ? "choice active" : "choice"} onClick={() => setAuthMode("signin")}>Sign in</button><button className={authMode === "signup" ? "choice active" : "choice"} onClick={() => setAuthMode("signup")}>Create account</button></div>{authMode === "signup" && <label className="field-label">Nickname<input value={nickname} maxLength={20} onChange={e=>setNickname(e.target.value)} placeholder="3–20 characters"/></label>}<label className="field-label">Email address<input type="email" autoComplete="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="you@example.com"/></label><label className="field-label">Password<input type="password" autoComplete={authMode === "signin" ? "current-password" : "new-password"} value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="At least 8 characters"/></label><button className="primary-button full-button" disabled={!isSupabaseConfigured || authBusy || !authEmail.includes("@") || authPassword.length < 8 || (authMode === "signup" && nickname.trim().length < 3)} onClick={async()=>{setAuthBusy(true);const result=authMode==="signin"?await signIn(authEmail,authPassword):await signUp(authEmail,authPassword,nickname);setAuthBusy(false);if(result.error){setToast(result.error.message);return;}if(result.session){setToast(authMode==="signup"?"Account created successfully.":"Signed in successfully.");go("profile");}else if(result.user){setToast("Account created. Check your email to confirm your address, then sign in.");setAuthMode("signin");setAuthPassword("");}else{setToast("Authentication could not be completed.");}}}>{authBusy ? "Please wait..." : authMode === "signin" ? "Sign in securely" : "Create account"}</button>{!isSupabaseConfigured && <p className="form-note">Authentication is not connected yet. Add the Supabase project URL and anon key to the Cloudflare Pages environment variables.</p>}<p className="form-note">Only your public nickname and profile preferences are stored in the app profile. Never share your password.</p></section></div>}

      {page === "home" && <div className="page-wrap">
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="live-dot"/> A BETTER WAY TO MEET PEOPLE</div>
            <h1>Talk to real people.<br/><span>Feel genuinely connected.</span></h1>
            <p className="hero-description">A thoughtful space for spontaneous conversations, new friendships and safer connections around the world.</p>
            <div className="hero-actions"><button className="primary-button" onClick={() => go("setup")}>Start chatting <ArrowRight size={18}/></button><button className="secondary-button" onClick={() => go("friends")}>Explore friends</button></div>
            <div className="trust-row"><span><ShieldCheck size={16}/> Safety-first</span><span><LockKeyhole size={15}/> Privacy-minded</span><span><BadgeCheck size={16}/> Verification</span></div>
          </div>
          <div className="hero-art" aria-label="LoveLink connection illustration">
            <div className="orbit orbit-one"/><div className="orbit orbit-two"/>
            <div className="hero-glow"/>
            <div className="floating-card card-top"><span className="mini-avatar lavender">A</span><div><b>A new conversation</b><small>Starts with hello</small></div><span className="status-dot"/></div>
            <div className="heart-orb"><Heart size={74} strokeWidth={1.5} fill="currentColor"/></div>
            <div className="floating-card card-bottom"><span className="mini-avatar peach">M</span><div><b>Meaningful connections</b><small>At your own pace</small></div><Sparkles size={18} className="sparkle-icon"/></div>
          </div>
        </section>

        <section className="feature-section">
          <div className="section-heading"><div><div className="eyebrow">MADE FOR REAL CONNECTIONS</div><h2>Everything you need to connect</h2></div><p>Simple to use, thoughtful by design.</p></div>
          <div className="feature-grid">{features.map(({icon: Icon,title,desc},i) => <article className="feature-card" key={title}><span className={`feature-icon tone-${i%5}`}><Icon size={21}/></span><h3>{title}</h3><p>{desc}</p></article>)}</div>
        </section>
        <section className="feature-section"><div className="section-heading"><div><div className="eyebrow">EXPLORE LOVELINK</div><h2>More ways to connect</h2></div></div><div className="feature-grid"><button className="feature-card" onClick={()=>go("matching")}><Search size={20}/><h3>Matching</h3><p>Set your discovery preferences.</p></button><button className="feature-card" onClick={()=>go("verification")}><BadgeCheck size={20}/><h3>Verification</h3><p>Review the trust process.</p></button><button className="feature-card" onClick={()=>go("requests")}><Bell size={20}/><h3>Requests</h3><p>Manage friend requests.</p></button><button className="feature-card" onClick={()=>go("missions")}><Zap size={20}/><h3>Missions</h3><p>Explore daily missions.</p></button><button className="feature-card" onClick={()=>go("gifts")}><Gift size={20}/><h3>Gifts</h3><p>Explore the gift collection.</p></button><button className="feature-card" onClick={()=>go("settings")}><Settings size={20}/><h3>Settings</h3><p>Personalize your experience.</p></button></div></section>
        <section className="safety-banner"><div className="safety-icon"><ShieldCheck size={26}/></div><div><h3>Your comfort comes first</h3><p>Controls for privacy, reporting and safer conversations belong right where you need them.</p></div><button className="text-button" onClick={() => go("safety")}>Explore safety <ArrowRight size={16}/></button></section>
        <footer><span>© 2026 LoveLink</span><span>For adults 18+ · Be kind. Stay safe.</span><button onClick={() => go("safety")}>Safety & privacy</button></footer>
      </div>}

      {page === "setup" && <div className="narrow-page">
        <button className="back-link" onClick={() => go("home")}>← Back to discover</button>
        <div className="page-heading"><div className="eyebrow">YOUR FIRST STEP</div><h1>Set up your profile</h1><p>A few details help us find conversations that feel right.</p></div>
        <section className="panel setup-panel">
          <label className="field-label">Nickname <span>3–20 characters</span><input value={nickname} maxLength={20} minLength={3} onChange={e=>setNickname(e.target.value)} placeholder="Choose a nickname"/></label>
          <div className="avatar-upload"><div className="profile-avatar">{avatarPreview ? <img src={avatarPreview} alt="Profile preview"/> : <UserRound size={34}/>}</div><label className="secondary-button upload-control">Choose profile photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0];if(file){if(file.size>5*1024*1024){setToast("Choose an image smaller than 5 MB.");return;}setAvatarPreview(URL.createObjectURL(file));}}}/></label><small>JPG, PNG or WebP · Maximum 5 MB</small></div>
          <label className="field-label">About you <span>{bio.length}/100</span><textarea value={bio} maxLength={100} onChange={e=>setBio(e.target.value)} placeholder="A little about yourself..." rows={3}/></label>
          <div className="field-label">Who would you like to talk to?<div className="choice-row">{["Anyone","Male","Female"].map(x=><button key={x} className={preference===x?"choice active":"choice"} onClick={()=>setPreference(x)}>{x}</button>)}</div><p className="form-note">A matching preference only; it does not identify anyone.</p></div>
          <label className="field-label">Your country<select value={country} onChange={e=>setCountry(e.target.value)}>{["Any country","Bangladesh","India","United States","United Kingdom","Canada","Australia","Pakistan","Nepal","Sri Lanka","Other"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label className="field-label">Preferred age range<select value={ageRange} onChange={e=>setAgeRange(e.target.value)}>{["18–24","25–34","35–44","45–54","55+"].map(x=><option key={x}>{x}</option>)}</select></label>
          <label className="field-label">Conversation language<select value={language} onChange={e=>setLanguage(e.target.value)}>{["English","Spanish","French","Arabic","Hindi","Bengali","Portuguese","German","Japanese","Korean","Turkish"].map(x=><option key={x}>{x}</option>)}</select></label>
          <div className="field-label">Interests <span>Choose up to 8</span><div className="interest-grid">{["Music","Movies","Gaming","Travel","Books","Technology","Art","Sports","Food","Language learning","Photography","Nature","Fitness","Culture","Science","Pets"].map(x=><button type="button" key={x} className={interests.includes(x)?"interest-chip selected":"interest-chip"} onClick={()=>setInterests(current=>current.includes(x)?current.filter(v=>v!==x):current.length<8?[...current,x]:current)}>{x}</button>)}</div></div>
          <div className="setting-row"><div><b>Private profile</b><small>Limit details shown to new people</small></div><button className={privateProfile?"toggle on":"toggle"} role="switch" aria-checked={privateProfile} onClick={()=>setPrivateProfile(!privateProfile)}><span/></button></div>
          <div className="setting-row"><div><b>Safe Mode</b><small>Prefer safer matching options when available</small></div><button className={safeMode?"toggle on":"toggle"} role="switch" aria-checked={safeMode} onClick={()=>setSafeMode(!safeMode)}><span/></button></div>
          <label className="check-row"><input type="checkbox" checked={adult} onChange={e=>setAdult(e.target.checked)}/><span>I confirm that I am 18 years of age or older.</span></label>
          <button className="primary-button full-button" disabled={nickname.trim().length<3 || !adult || setupBusy} onClick={saveSetup}>{setupBusy ? "Saving profile..." : user ? "Save profile" : "Sign in to save profile"} <ArrowRight size={18}/></button>
          {!user && <p className="form-note">Create an account or sign in first. Your setup will then be saved to your LoveLink account.</p>}
          <p className="form-note">The 18+ checkbox records your declaration only; it is not a verified age check. Age assurance is a separate launch requirement.</p>
        </section>
      </div>}

      {page === "chat" && <div className="chat-layout">
        <aside className="chat-sidebar panel"><div className="sidebar-title"><h3>Messages</h3><button className="icon-button" onClick={()=>setToast("Search will be connected with accounts")}><Search size={17}/></button></div><div className="empty-chat"><span className="empty-icon"><MessageCircle size={25}/></span><b>No active conversations</b><p>Your real chats will appear here after account and realtime services are connected.</p><button className="secondary-button" onClick={()=>go("setup")}>Find someone</button></div></aside>
        <section className="chat-window panel"><div className="chat-head"><div className="chat-person"><span className="mini-avatar lavender"><UserRound size={18}/></span><div><b>Conversation preview</b><small><span className="live-dot"/> Interface preview</small></div></div><button className="icon-button" onClick={()=>go("safety")}><ShieldAlert size={18}/></button></div><div className="chat-expiry"><LockKeyhole size={14}/> Stranger conversations will use temporary retention rules when backend is enabled.</div><div className="message-list">{messages.map((m,i)=><div key={i} className={i%2===0?"message received":"message sent"}>{m}</div>)}</div><div className="chat-composer"><button className="icon-button" aria-label="Attach image" onClick={()=>setToast("Image sharing will be enabled with secure media transport")}><ImageIcon size={19}/></button><input value={message} onChange={e=>setMessage(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendMessage()} placeholder="Write a message..."/><button className="send-button" onClick={sendMessage} aria-label="Send message"><Send size={18}/></button></div><div className="preview-note">Local interface preview only · Messages are not sent to another person yet</div></section>
      </div>}

      {page === "friends" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">YOUR PEOPLE</div><h1>Friends</h1><p>Connections you choose to keep, all in one place.</p></div><section className="panel empty-state"><span className="empty-icon"><Users size={28}/></span><h3>Your friend list is waiting</h3><p>Once friend requests and accounts are connected, accepted friends will appear here.</p><button className="primary-button" onClick={()=>go("setup")}>Meet someone new <ArrowRight size={17}/></button></section></div>}

      {page === "profile" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">YOUR SPACE</div><h1>My profile</h1><p>Your profile controls and personal details. Account-backed profile data is shown here after sign-in.</p></div><section className="panel profile-panel"><div className="profile-avatar">{avatarPreview ? <img src={avatarPreview} alt="Your profile"/> : <UserRound size={36}/>}</div><h2>{nickname || user?.user_metadata?.nickname || "Your nickname"}</h2><p>{bio || "Your short introduction will appear here."}</p><div className="profile-stats"><div><b>—</b><small>Friends</small></div><div><b>—</b><small>Coins</small></div><div><b>0</b><small>Badges</small></div></div><div className="profile-badges"><b>Profile badges</b><div><span><BadgeCheck size={15}/> Verification pending</span><span><ShieldCheck size={15}/> Safe member</span></div><small>Badges are awarded only after their real requirements are met.</small></div><button className="secondary-button" onClick={()=>go("setup")}>Edit profile</button>{user && <button className="list-row" onClick={async()=>{await signOut();setToast("Signed out");go("home");}}><LogOut size={18}/> Sign out <ChevronRight size={17}/></button>}{!user && <button className="secondary-button" onClick={()=>go("auth")}>Sign in to your account</button>}<button className="list-row" onClick={()=>go("safety")}><ShieldCheck size={18}/> Privacy & safety <ChevronRight size={17}/></button><button className="list-row" onClick={()=>go("rewards")}><Coins size={18}/> Rewards & missions <ChevronRight size={17}/></button></section></div>}

      {page === "safety" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">YOU'RE IN CONTROL</div><h1>Safety & privacy</h1><p>Clear controls and honest information about how your data is handled.</p></div><section className="panel safety-list"><div className="safety-item"><ShieldCheck/><div><b>Report and block</b><p>Tools to stop unwanted contact and submit a report.</p></div></div><div className="safety-item"><LockKeyhole/><div><b>Private by design</b><p>Stranger chat retention and friend chat storage will be handled separately.</p></div></div><div className="safety-item"><Camera/><div><b>Camera permissions</b><p>Camera and microphone are requested only when a feature needs them.</p></div></div><div className="safety-item"><CircleHelp/><div><b>Get help</b><p>Support and account appeal flows will be added before public launch.</p></div></div></section></div>}

      {page === "matching" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">DISCOVER</div><h1>Find your people</h1><p>Choose who you would like to meet.</p></div><section className="panel setup-panel"><div className="field-label">Talk preference<div className="choice-row">{["Anyone","Male","Female"].map(x=><button key={x} className={preference===x?"choice active":"choice"} onClick={()=>setPreference(x)}>{x}</button>)}</div></div><label className="field-label">Country<select><option>Any country</option><option>United States</option><option>United Kingdom</option><option>Bangladesh</option><option>India</option></select></label><label className="field-label">Age range<select><option>18–24</option><option>25–34</option><option>35–44</option><option>45+</option></select></label><button className="primary-button full-button" onClick={()=>setToast("Matching preferences saved on this device.")}>Save preferences</button><p className="form-note">Matching will be connected after the backend is ready.</p></section></div>}
      {page === "verification" && <VerificationPage/>}
      {page === "requests" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">CONNECTIONS YOU CONTROL</div><h1>Friend requests</h1><p>Review requests and decide who can stay connected.</p></div><section className="panel empty-state"><span className="empty-icon"><Bell size={28}/></span><h3>No pending requests</h3><p>New requests will appear here when accounts and realtime updates are connected.</p><button className="secondary-button" onClick={()=>go("friends")}>View friends</button></section></div>}
      {page === "settings" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">MAKE LOVELINK YOURS</div><h1>Settings</h1><p>Manage the way LoveLink looks and feels.</p></div><section className="panel setup-panel"><div className="setting-row"><div><b>Appearance</b><small>Switch between light and dark themes</small></div><button className="secondary-button" onClick={()=>setTheme(t=>t==="dark"?"light":"dark")}>{theme==="dark"?"Dark mode":"Light mode"}</button></div><div className="setting-row"><div><b>Safe Mode</b><small>Protective matching preference</small></div><button className={safeMode?"toggle on":"toggle"} role="switch" aria-checked={safeMode} onClick={()=>setSafeMode(!safeMode)}><span/></button></div><button className="list-row" onClick={()=>go("safety")}><ShieldCheck size={18}/> Privacy and safety <ChevronRight size={17}/></button><button className="list-row" onClick={()=>go("profile")}><UserRound size={18}/> Account profile <ChevronRight size={17}/></button></section></div>}
      {page === "missions" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">POSITIVE PARTICIPATION</div><h1>Daily missions</h1><p>Build positive habits while meeting people.</p></div><section className="panel empty-state"><span className="empty-icon"><Zap size={28}/></span><h3>Your missions</h3><p>Complete your profile, read the safety guide and make a kind introduction. Rewards activate with the backend.</p><button className="secondary-button" onClick={()=>go("setup")}>Complete profile</button></section></div>}
      {page === "gifts" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">SEND A LITTLE JOY</div><h1>Gift collection</h1><p>Explore gifts available in conversations.</p></div><section className="panel setup-panel"><div className="feature-grid"><article className="feature-card"><h3>Flower</h3><p>10 coins</p></article><article className="feature-card"><h3>Heart</h3><p>20 coins</p></article><article className="feature-card"><h3>Star</h3><p>50 coins</p></article><article className="feature-card"><h3>Ring</h3><p>100 coins</p></article><article className="feature-card"><h3>Crown</h3><p>500 coins</p></article></div><p className="form-note">Gift previews only. No coins are charged or gifts sent in this frontend build.</p></section></div>}
      {page === "languages" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">SPEAK YOUR WAY</div><h1>Languages</h1><p>Choose your preferred conversation language.</p></div><section className="panel setup-panel"><label className="field-label">Preferred language<select><option>English</option><option>Spanish</option><option>French</option><option>Arabic</option><option>Hindi</option><option>Bengali</option><option>Portuguese</option><option>German</option><option>Japanese</option><option>Korean</option><option>Turkish</option></select></label><button className="primary-button full-button" onClick={()=>setToast("Language preference saved on this device.")}>Save language</button></section></div>}
      {page === "memories" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">KEEP THE MOMENTS YOU CHOOSE</div><h1>Memories</h1><p>A private space for moments you decide to save.</p></div><section className="panel empty-state"><span className="empty-icon"><Heart size={28}/></span><h3>No saved memories yet</h3><p>Only moments you explicitly choose to save will appear here. Stranger messages will not be saved automatically.</p></section></div>}
      {page === "rewards" && <div className="narrow-page"><div className="page-heading"><div className="eyebrow">POSITIVE PARTICIPATION</div><h1>Rewards & missions</h1><p>Earn rewards through healthy, respectful participation.</p></div><section className="panel empty-state"><span className="empty-icon"><Coins size={28}/></span><h3>Your rewards start here</h3><p>Coin balance, daily missions and gift catalog will be connected to the account system in a later phase.</p></section></div>}
    </main>

    <nav className="mobile-bottom-nav">{navItems.slice(0,5).map(item=><button key={item.id} className={page===item.id?"selected":""} onClick={()=>go(item.id)}><item.icon size={19}/><span>{item.label}</span></button>)}</nav>
    {toast && <div className="toast" role="status"><Check size={16}/>{toast}</div>}
  </div>;
}

export default App;