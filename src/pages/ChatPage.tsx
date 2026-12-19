import { useEffect, useRef, useState } from "react";
import CallPanel from "./CallPanel";
import { TRANSLATION_LANGUAGES, translateText } from "../lib/translation";
import { ArrowLeft, Ban, Check, CircleHelp, Flag, Gift, Heart, Image as ImageIcon, Languages, LockKeyhole, MoreHorizontal, Phone, Reply, Send, ShieldAlert, Smile, Sparkles, Star, ThumbsUp, Video, Volume2, X } from "lucide-react";
import { supabase } from "../lib/supabase";

type ChatMessage = { id:string; text:string; mine:boolean; time:string; reply?:string; reaction?:string; image?:boolean; translatedText?:string; translatedLanguage?:string; imageUrl?:string };
const quickReplies = ["Hey! How's your day?","That's interesting!","Tell me more","Nice to meet you."];
const stickerNames = ["hello","heart","thanks","wow","cute","love"];

export default function ChatPage({ onSafety, onNext, chatId, userId }: { onSafety: () => void; onNext: () => void; chatId: string | null; userId: string }) {
  const [messages,setMessages] = useState<ChatMessage[]>([]);
  const [otherUserId,setOtherUserId] = useState<string|null>(null);
  const [loading,setLoading] = useState(true);
  const [draft,setDraft] = useState("");
  const [replyTo,setReplyTo] = useState<ChatMessage|null>(null);
  const [showReactions,setShowReactions] = useState<string|null>(null);
  const [showStickers,setShowStickers] = useState(false);
  const [showAttach,setShowAttach] = useState(false);
  const [showMore,setShowMore] = useState(false);
  const [showTheme,setShowTheme] = useState(false);
  const [chatTheme,setChatTheme] = useState("violet");
  const [translationLanguage,setTranslationLanguage] = useState(() => { const saved=localStorage.getItem("lovelink-translation-language")||"off"; const legacy=TRANSLATION_LANGUAGES.find(x=>x.name.toLowerCase()===saved.toLowerCase()); return legacy?.code || saved; });
  const [showTranslationSettings,setShowTranslationSettings] = useState(false);
  const [callMode,setCallMode] = useState<"voice"|"video"|null>(null);
  const [typing,setTyping] = useState(false);
  const [muted,setMuted] = useState(false);
  const [blocked,setBlocked] = useState(false);
  const [reportOpen,setReportOpen] = useState(false);
  const [reportReason,setReportReason] = useState("Harassment or bullying");
  const [toast,setToast] = useState("");
  const [elapsed,setElapsed] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(()=>{ const t=window.setInterval(()=>setElapsed(v=>v+1),60000); return ()=>window.clearInterval(t); },[]);
  useEffect(()=>{
    const client=supabase;
    if(!client||!chatId||!userId){setLoading(false);return;}
    let alive=true;
    const load=async()=>{
      const [{data:members,error:memberError},{data:rows,error:messageError}]=await Promise.all([
        client.from("chat_members").select("user_id").eq("chat_id",chatId).is("left_at",null),
        client.from("messages").select("id,body,sender_id,created_at,message_type,sticker_key").eq("chat_id",chatId).is("deleted_at",null).order("created_at",{ascending:true}).limit(200)
      ]);
      if(!alive)return;
      if(memberError||messageError){setToast(memberError?.message||messageError?.message||"Could not load this conversation.");setLoading(false);return;}
      setOtherUserId((members||[]).find(x=>x.user_id!==userId)?.user_id||null);
      const mapped:ChatMessage[]=await Promise.all((rows||[]).map(async(m:any)=>{
        let imageUrl:string|undefined;
        if(m.message_type==="image_signal"&&m.body){const signed=await client.storage.from("chat-attachments").createSignedUrl(m.body,3600);imageUrl=signed.data?.signedUrl;}
        return {id:m.id,text:m.body||m.sticker_key||"Attachment",mine:m.sender_id===userId,time:new Date(m.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),image:m.message_type==="image_signal",imageUrl};
      }));
      if(mapped.length){const {data:reacts}=await client.from("message_reactions").select("message_id,reaction,user_id").in("message_id",mapped.map(x=>x.id));const own=new Map((reacts||[]).filter((x:any)=>x.user_id===userId).map((x:any)=>[x.message_id,x.reaction]));for(const item of mapped)item.reaction=own.get(item.id) as string|undefined;}
      if(alive)setMessages(mapped);
      setLoading(false);
    };
    void load();
    const channel=client.channel("lovelink-chat-"+chatId).on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:"chat_id=eq."+chatId},payload=>{
      const m=payload.new as any;
      void (async()=>{let imageUrl:string|undefined;if(m.message_type==="image_signal"&&m.body){const signed=await client.storage.from("chat-attachments").createSignedUrl(m.body,3600);imageUrl=signed.data?.signedUrl;}setMessages(current=>current.some(x=>x.id===m.id)?current:[...current,{id:m.id,text:m.body||m.sticker_key||"Attachment",mine:m.sender_id===userId,time:new Date(m.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),image:m.message_type==="image_signal",imageUrl}]);})();
    }).subscribe();
    return ()=>{alive=false;void client.removeChannel(channel);};
  },[chatId,userId]);

  useEffect(()=>{ if(listRef.current) listRef.current.scrollTop=listRef.current.scrollHeight; },[messages,typing]);
  useEffect(() => {
    if (translationLanguage === "off") {
      setMessages(current => current.some(m => m.translatedText) ? current.map(m => ({ ...m, translatedText: undefined, translatedLanguage: undefined })) : current);
      return;
    }
    const controller = new AbortController();
    const pending = messages.filter(message => !message.mine && !message.image && message.text.trim() && (!message.translatedText || message.translatedLanguage !== translationLanguage));
    for (const message of pending) {
      void translateText(message.text, translationLanguage, controller.signal)
        .then(translatedText => {
          if (!controller.signal.aborted) setMessages(current => current.map(item => item.id === message.id ? { ...item, translatedText, translatedLanguage: translationLanguage } : item));
        })
        .catch(error => {
          if (!controller.signal.aborted) setToast(error instanceof Error ? error.message : "Translation failed. Try again.");
        });
    }
    return () => controller.abort();
  }, [translationLanguage, messages]);

  useEffect(()=>{ if(!toast)return; const t=window.setTimeout(()=>setToast(""),2400); return ()=>window.clearTimeout(t); },[toast]);

  const send=async(text=draft)=>{
    const value=text.trim();if(!value||blocked)return;
    if(!supabase||!chatId){setToast("No active conversation is open. Start a live match first.");return;}
    const {error}=await supabase.from("messages").insert({chat_id:chatId,sender_id:userId,body:value,message_type:"text"});
    if(error){setToast(error.message);return;}
    setDraft("");setReplyTo(null);setShowStickers(false);
  };
  const react=async(id:string,value:string)=>{
    if(!supabase||!userId||id.startsWith("local-")){setToast("Reaction is available on delivered messages.");return;}
    const current=messages.find(m=>m.id===id)?.reaction;
    const {error}=current===value
      ?await supabase.from("message_reactions").delete().eq("message_id",id).eq("user_id",userId)
      :await supabase.from("message_reactions").upsert({message_id:id,user_id:userId,reaction:value},{onConflict:"message_id,user_id"});
    if(error){setToast(error.message);return;}
    setMessages(v=>v.map(m=>m.id===id?{...m,reaction:current===value?undefined:value}:m));setShowReactions(null);
  };
  const next=async()=>{setReplyTo(null);setBlocked(false);setElapsed(0);if(supabase&&chatId){const {error}=await supabase.rpc("leave_chat",{p_chat_id:chatId});if(error){setToast(error.message);return;}}onNext();};
  const addImage=async(file?:File)=>{
    if(!file)return;
    if(!file.type.startsWith("image/")){setToast("Choose an image file.");return;}
    if(file.size>8*1024*1024){setToast("Choose an image smaller than 8 MB.");return;}
    if(!supabase||!chatId){setToast("Open a live conversation before sharing an image.");return;}
    const ext=file.name.split(".").pop()?.toLowerCase()||"jpg";
    const path=chatId+"/"+userId+"/"+Date.now()+"."+ext;
    const {error:uploadError}=await supabase.storage.from("chat-attachments").upload(path,file,{contentType:file.type,upsert:false});
    if(uploadError){setToast(uploadError.message);return;}
    const {error:messageError}=await supabase.from("messages").insert({chat_id:chatId,sender_id:userId,body:path,message_type:"image_signal"});
    if(messageError){await supabase.storage.from("chat-attachments").remove([path]);setToast(messageError.message);return;}
    setShowAttach(false);setToast("Image sent securely.");
  };
  const elapsedLabel=elapsed<60?elapsed+" min":"60 min";
  const reactions=[{icon:Heart,label:"heart"},{icon:ThumbsUp,label:"laugh"},{icon:Smile,label:"surprised"},{icon:Star,label:"sad"}];

  return <div className={"chat-experience theme-"+chatTheme}>
    <header className="chat-experience-head">
      <button className="chat-back" onClick={next} aria-label="Leave conversation"><ArrowLeft size={19}/></button>
      <div className="chat-stranger-avatar">?</div>
      <div className="chat-stranger-info"><b>Stranger</b><span><i/> Connected · Private conversation</span></div>
      <div className="chat-head-actions"><button className="chat-tool" onClick={()=>setCallMode("voice")} aria-label="Voice call"><Phone size={18}/></button><button className="chat-tool" onClick={()=>setCallMode("video")} aria-label="Video call"><Video size={18}/></button><button className="chat-tool" onClick={()=>setShowMore(v=>!v)} aria-label="More options"><MoreHorizontal size={19}/></button></div>
    </header>
    <div className="chat-private-strip"><LockKeyhole size={13}/> Stranger chat · Temporary session · {elapsedLabel} elapsed <button onClick={onSafety}>Safety</button></div>
    <div className="chat-toolbar"><button onClick={()=>setShowTheme(v=>!v)}><Sparkles size={15}/> Theme</button><button className={translationLanguage!=="off"?"chat-translation-active":""} onClick={()=>setShowTranslationSettings(v=>!v)}><Languages size={15}/> {translationLanguage==="off"?"Translate: Off":"Translate: "+(TRANSLATION_LANGUAGES.find(x=>x.code===translationLanguage)?.name||translationLanguage)}</button><button onClick={()=>setMuted(v=>!v)}><Volume2 size={15}/>{muted?"Unmute":"Sound"}</button><button onClick={()=>setShowMore(v=>!v)}><ShieldAlert size={15}/> Safety</button></div>
    {showTranslationSettings&&<div className="chat-translation-panel"><div><b>Incoming message translation</b><small>Original message stays visible. Your own messages are never translated.</small></div><select value={translationLanguage} onChange={e=>{setTranslationLanguage(e.target.value);localStorage.setItem("lovelink-translation-language",e.target.value);}}><option value="off">Off — show original only</option>{TRANSLATION_LANGUAGES.map(language=><option key={language.code} value={language.code}>{language.name}</option>)}</select><small>{translationLanguage==="off"?"Translation is off by default.":"Incoming messages are translated below the original text. Your outgoing messages stay unchanged."}</small></div>}
    {showTheme&&<div className="chat-theme-picker"><b>Conversation theme</b>{["violet","rose","ocean","forest"].map(t=><button key={t} className={"theme-dot "+t+(chatTheme===t?" chosen":"")} onClick={()=>{setChatTheme(t);setShowTheme(false);}} aria-label={t+" theme"}/>)}</div>}
    {showMore&&<div className="chat-more-menu"><button onClick={()=>{setReportOpen(true);setShowMore(false);}}><Flag size={16}/> Report user</button><button onClick={async()=>{if(!supabase||!otherUserId){setToast("No other participant found in this chat.");return;}const {error}=await supabase.from("blocks").insert({blocker_id:userId,blocked_id:otherUserId});if(error&&error.code!=="23505"){setToast(error.message);return;}setBlocked(true);setShowMore(false);await supabase.rpc("leave_chat",{p_chat_id:chatId});setToast("This user is blocked for your account.");onNext();}}><Ban size={16}/> Block user</button><button onClick={()=>{setShowMore(false);onSafety();}}><CircleHelp size={16}/> Safety center</button></div>}
    <div className="chat-message-scroll" ref={listRef}>
      <div className="chat-session-note"><span/> {loading?"Loading secure conversation…":chatId?"Live conversation. Be respectful and protect your personal information.":"No active conversation. Start matching to connect."}</div>
      {messages.map(m=><div key={m.id} className={m.mine?"chat-message-row mine":"chat-message-row"}>
        {!m.mine&&<span className="chat-mini-avatar">?</span>}
        <div className="chat-message-content">
          {m.reply&&<div className="chat-reply-quote"><Reply size={12}/>{m.reply}</div>}
          <div className={"chat-bubble "+(m.mine?"outgoing":"incoming")}>
            {m.image?(m.imageUrl?<img className="chat-shared-image" src={m.imageUrl} alt="Shared privately in this conversation"/>:<div className="chat-image-placeholder"><ImageIcon size={22}/><b>Private image</b><span>Loading secure image…</span></div>):m.text}
          </div>
          {!m.mine&&translationLanguage!=="off"&&<div className="chat-translation-result"><Languages size={12}/><span>{m.translatedText||"Translating…"}</span></div>}
          <div className="chat-message-meta"><span>{m.time}</span>{m.reaction&&<span className="chat-reaction-pill">{m.reaction}</span>}<button onClick={()=>setReplyTo(m)} aria-label="Reply"><Reply size={12}/></button><button onClick={()=>setShowReactions(showReactions===m.id?null:m.id)} aria-label="React"><Smile size={13}/></button></div>
          {showReactions===m.id&&<div className="chat-reaction-picker">{reactions.map(({icon:Icon,label})=><button key={label} onClick={()=>react(m.id,label)} aria-label={label}><Icon size={17}/></button>)}</div>}
        </div>
      </div>)}
      {typing&&!blocked&&<div className="chat-typing"><span/><span/><span/> Stranger is typing</div>}
      {blocked&&<div className="chat-blocked"><Ban size={20}/> This conversation is blocked in the preview.</div>}
    </div>
    {replyTo&&!blocked&&<div className="chat-replying"><Reply size={14}/><span><b>Replying to</b> {replyTo.text}</span><button onClick={()=>setReplyTo(null)}><X size={16}/></button></div>}
    {showStickers&&!blocked&&<div className="chat-sticker-panel"><div className="sticker-panel-head"><b>Stickers</b><button onClick={()=>setShowStickers(false)}><X size={16}/></button></div><div className="sticker-grid">{stickerNames.map(name=><button key={name} onClick={()=>send("["+name+" sticker]")}>{name.toUpperCase()}</button>)}</div><small>PNG sticker assets will load automatically from assets/stickers when added.</small></div>}
    {showAttach&&!blocked&&<div className="chat-attach-panel"><button onClick={()=>fileRef.current?.click()}><ImageIcon size={18}/> Choose image</button><button onClick={()=>{setShowAttach(false);setToast("Gift sending will be enabled with the wallet service.");}}><Gift size={18}/> Send a gift</button><input ref={fileRef} hidden type="file" accept="image/*" onChange={e=>addImage(e.target.files?.[0])}/></div>}
    <div className="chat-composer-wrap">
      <div className="chat-quick-replies">{quickReplies.map(q=><button key={q} onClick={()=>send(q)} disabled={blocked}>{q}</button>)}</div>
      <div className="chat-composer-full"><button className="chat-composer-icon" onClick={()=>setShowAttach(v=>!v)} disabled={blocked} aria-label="Attach"><ImageIcon size={19}/></button><button className="chat-composer-icon" onClick={()=>setShowStickers(v=>!v)} disabled={blocked} aria-label="Stickers"><Smile size={19}/></button><input value={draft} disabled={blocked} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send();}}} placeholder={blocked?"Conversation blocked":"Write a message..."}/><button className="chat-send-button" disabled={!draft.trim()||blocked} onClick={()=>send()} aria-label="Send message"><Send size={18}/></button></div>
      <div className="chat-composer-footer"><span>Be kind. Never share passwords or private details.</span><button onClick={next}>Next stranger <ArrowLeft size={13}/></button></div>
    </div>
    {callMode&&<CallPanel mode={callMode} onClose={()=>setCallMode(null)}/>}
    {reportOpen&&<div className="chat-modal-backdrop"><div className="chat-report-modal"><button className="chat-modal-close" onClick={()=>setReportOpen(false)}><X size={18}/></button><span className="report-icon"><Flag size={21}/></span><h2>Report this user</h2><p>Choose the reason that best describes your concern. Reports will be submitted once moderation services are connected.</p><select value={reportReason} onChange={e=>setReportReason(e.target.value)}>{["Harassment or bullying","Sexual content","Hate or threats","Spam or scam","Underage concern","Other safety concern"].map(x=><option key={x}>{x}</option>)}</select><button className="primary-button full-button" onClick={async()=>{if(!supabase||!otherUserId){setToast("No other participant found in this chat.");return;}const reasonMap:Record<string,string>={"Harassment or bullying":"harassment","Sexual content":"sexual_message","Hate or threats":"harassment","Spam or scam":"spam","Underage concern":"fake_profile","Other safety concern":"other"};const {error}=await supabase.from("reports").insert({reporter_id:userId,reported_id:otherUserId,chat_id:chatId,reason:reasonMap[reportReason]||"other"});if(error){setToast(error.message);return;}setReportOpen(false);await supabase.rpc("leave_chat",{p_chat_id:chatId});setToast("Report submitted to the moderation queue.");onNext();}}><Flag size={16}/> Continue report preview</button></div></div>}
    {toast&&<div className="chat-toast"><Check size={15}/>{toast}</div>}
  </div>;
}
