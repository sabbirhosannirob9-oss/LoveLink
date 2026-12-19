import { useEffect, useRef, useState } from "react";
import { BadgeCheck, ShieldCheck, LockKeyhole, LoaderCircle, AlertCircle } from "lucide-react";
import { supabase } from "../lib/supabase";

declare global { interface Window { snsWebSdk?: any } }

export default function VerificationPage({userId}:{userId?:string}) {
  const [status,setStatus]=useState("unverified");
  const [gender,setGender]=useState("");
  const [locked,setLocked]=useState(false);
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [sdkReady,setSdkReady]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const sdkRef=useRef<any>(null);

  useEffect(()=>{
    if(!supabase||!userId)return;
    let alive=true;
    const load=async()=>{
      const {data,error:e}=await supabase!.from("profiles").select("verification_status,gender,gender_locked").eq("id",userId).maybeSingle();
      if(!alive)return;
      if(e){setError(e.message);return;}
      if(data){setStatus(data.verification_status||"unverified");setGender(data.gender||"");setLocked(Boolean(data.gender_locked));}
    };
    void load();
    const channel=supabase.channel("verification-status-"+userId).on("postgres_changes",{event:"UPDATE",schema:"public",table:"profiles",filter:"id=eq."+userId},payload=>{
      const p=payload.new as any;setStatus(p.verification_status||"unverified");setGender(p.gender||"");setLocked(Boolean(p.gender_locked));
    }).subscribe();
    const timer=window.setInterval(()=>void load(),8000);
    return()=>{alive=false;window.clearInterval(timer);void supabase?.removeChannel(channel);sdkRef.current?.destroy?.();};
  },[userId,refresh]);

  const getToken=async()=>{
    if(!supabase)throw new Error("Supabase is not configured.");
    const {data,error:e}=await supabase.functions.invoke("sumsub-access-token");
    if(e)throw new Error(e.message);
    if(data?.error)throw new Error(data.error);
    if(!data?.token)throw new Error("No verification token returned.");
    return data.token as string;
  };

  const launch=async()=>{
    if(!supabase||!userId){setError("Sign in before starting verification.");return;}
    if(!gender){setError("Choose your gender first. It will lock only after successful verification.");return;}
    if(!consent){setError("Please consent to identity and biometric processing by the verification provider.");return;}
    setBusy(true);setError("");
    try{
      const {error:saveError}=await supabase.from("profiles").update({gender}).eq("id",userId);
      if(saveError)throw saveError;
      const token=await getToken();
      if(!window.snsWebSdk){
        await new Promise<void>((resolve,reject)=>{
          const existing=document.querySelector<HTMLScriptElement>('script[data-sumsub-sdk="true"]');
          if(existing){existing.addEventListener("load",()=>resolve(),{once:true});existing.addEventListener("error",()=>reject(new Error("Could not load verification SDK.")),{once:true});if(window.snsWebSdk)resolve();return;}
          const script=document.createElement("script");script.src="https://static.sumsub.com/idensic/static/sns-websdk-builder.js";script.async=true;script.dataset.sumsubSdk="true";script.onload=()=>resolve();script.onerror=()=>reject(new Error("Could not load verification SDK."));document.head.appendChild(script);
        });
      }
      if(!window.snsWebSdk)throw new Error("Verification SDK did not initialize.");
      const instance=window.snsWebSdk.init(token,()=>getToken()).withConf({lang:"en",theme:"light"}).withOptions({addViewportTag:true,adaptIframeHeight:true})
        .on("idCheck.onError",(e:any)=>setError(e?.message||"Verification could not continue."))
        .on("idCheck.onStepCompleted",()=>setError(""))
        .onMessage((type:string)=>{if(type==="idCheck.onApplicantSubmitted"){setStatus("pending");setError("Submitted. The provider is checking your identity automatically.");}})
        .build();
      sdkRef.current=instance;
      setSdkReady(true);
      window.setTimeout(()=>instance.launch("#sumsub-websdk-container"),100);
    }catch(e){setError(e instanceof Error?e.message:"Could not start verification.");}
    finally{setBusy(false);}
  };

  return <div className="narrow-page verification-page">
    <div className="page-heading"><div className="eyebrow">AUTOMATED IDENTITY CHECK</div><h1>Profile verification</h1><p>Identity document, selfie match and liveness are checked by the verification provider.</p></div>
    <section className="panel verification-panel">
      <div className="verification-intro"><span className="verification-symbol"><ShieldCheck size={25}/></span><div><h2>Automatic verification</h2><p>No LoveLink moderator approval is required for standard provider decisions.</p></div></div>
      <div className="review-result"><BadgeCheck size={20}/><div><b>Current status: {status}</b><p>{status==="verified"?"Your identity check passed. Your selected gender is now locked.":status==="pending"?"Your submission is being processed. This page updates when the provider returns a decision.":status==="rejected"?"The provider did not approve this attempt. Review the provider guidance and try again if allowed.":"Choose your details and start the secure identity check."}</p></div></div>
      {!locked&&status!=="verified"&&<label className="field-label">Gender (self-declared; never inferred from your face)
        <select value={gender} onChange={e=>setGender(e.target.value)}><option value="">Choose gender</option><option value="female">Female</option><option value="male">Male</option><option value="non_binary">Non-binary</option><option value="prefer_not_to_say">Prefer not to say</option></select>
      </label>}
      {locked&&<div className="setting-row"><div><b>Gender locked</b><small>Your selected value cannot be changed after verification.</small></div><LockKeyhole size={19}/></div>}
      {status!=="verified"&&<label className="check-row"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>I agree to the provider processing my identity document, selfie and biometric liveness data for verification.</span></label>}
      {status!=="verified"&&status!=="pending"&&<button className="primary-button full-button" disabled={busy||!userId} onClick={()=>void launch()}>{busy?<><LoaderCircle size={17}/> Starting secure check…</>:"Start automatic verification"}</button>}
      {error&&<p className="verification-error"><AlertCircle size={16}/>{error}</p>}
      <div id="sumsub-websdk-container" style={{width:"100%",minHeight:sdkReady?520:0,marginTop:16}}/>
      <div className="verification-disclaimer"><ShieldCheck size={17}/><p><b>Privacy:</b> LoveLink does not estimate gender from facial appearance or store face templates. The verification provider processes identity evidence under its own privacy terms. A provider decision is required before the verified badge is issued.</p></div>
    </section>
  </div>;
}