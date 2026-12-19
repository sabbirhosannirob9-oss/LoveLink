import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Camera, CheckCircle2, Circle, ShieldCheck, Video, XCircle } from "lucide-react";
import { supabase } from "../lib/supabase";

const steps = ["Face centered", "Blink naturally", "Look left", "Look right"];

export default function VerificationPage({userId}:{userId?:string}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraState, setCameraState] = useState<"idle" | "starting" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState<number[]>([]);
  const [showReview, setShowReview] = useState(false);
  const [verificationStatus,setVerificationStatus]=useState("unverified");
  const [submitting,setSubmitting]=useState(false);
  const [submitError,setSubmitError]=useState("");
  const [isStaff,setIsStaff]=useState(false);
  const [pending,setPending]=useState<any[]>([]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraState("idle");
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access is unavailable. Use a supported browser over HTTPS.");
      setCameraState("error");
      return;
    }
    setCameraState("starting");
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setCameraState("ready");
    } catch {
      setError("Camera permission was denied or no camera is available. You can review the requirements without enabling your camera.");
      setCameraState("error");
    }
  };

  useEffect(() => { if (cameraState === "ready" && videoRef.current && streamRef.current) videoRef.current.srcObject = streamRef.current; }, [cameraState]);
  useEffect(()=>{if(!supabase||!userId)return;let active=true;void supabase.from("profiles").select("verification_status,role").eq("id",userId).maybeSingle().then(async({data})=>{if(!active||!data)return;setVerificationStatus(data.verification_status);const staff=data.role==="admin"||data.role==="moderator";setIsStaff(staff);if(staff){const {data:rows}=await supabase!.from("face_verifications").select("id,user_id,created_at,status").eq("status","pending").order("created_at",{ascending:true});if(active)setPending(rows||[]);}});return()=>{active=false;};},[userId]);
  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), []);

  const reviewRequest=async(id:string,status:"verified"|"rejected")=>{if(!supabase)return;const {error:e}=await supabase.rpc("review_face_verification",{p_verification_id:id,p_status:status,p_note:status==="verified"?"Approved by moderator":"Rejected by moderator"});if(e){setSubmitError(e.message);return;}setPending(current=>current.filter(x=>x.id!==id));};

  const requestReview=async()=>{if(!supabase||!userId){setSubmitError("Sign in to request verification review.");return;}setSubmitting(true);setSubmitError("");const {error:e}=await supabase.from("face_verifications").insert({user_id:userId,status:"pending",liveness_passed:false,attempt_number:1});setSubmitting(false);if(e){setSubmitError(e.message);return;}const {error:profileError}=await supabase.from("profiles").update({verification_status:"pending"}).eq("id",userId);if(profileError){setSubmitError(profileError.message);return;}setVerificationStatus("pending");setShowReview(false);};

  const toggleStep = (index: number) => {
    setCompleted(current => current.includes(index) ? current.filter(x => x !== index) : [...current, index]);
  };

  return <div className="narrow-page verification-page">
    <div className="page-heading"><div className="eyebrow">TRUST & AUTHENTICITY</div><h1>Profile verification</h1><p>Verification status: {verificationStatus}. A camera preview is not identity verification.</p></div>
    <section className="panel verification-panel">
      <div className="verification-intro"><span className="verification-symbol"><ShieldCheck size={25}/></span><div><h2>Protect the community</h2><p>Verification is optional in this preview. No video is uploaded or stored.</p></div></div>
      <div className="camera-stage">
        {cameraState === "ready" ? <video ref={videoRef} autoPlay muted playsInline aria-label="Live camera preview"/> : <div className="camera-placeholder"><Camera size={35}/><b>{cameraState === "starting" ? "Opening camera…" : "Camera preview"}</b><span>{cameraState === "error" ? "Camera unavailable" : "Your camera stays on this device in this preview."}</span></div>}
        {cameraState === "ready" && <div className="camera-guide"><span/></div>}
      </div>
      {error && <p className="verification-error"><XCircle size={16}/>{error}</p>}
      <div className="verification-actions">
        {cameraState === "ready" ? <button className="secondary-button" onClick={stopCamera}>Turn camera off</button> : <button className="primary-button" onClick={startCamera} disabled={cameraState === "starting"}><Video size={17}/>{cameraState === "starting" ? "Opening camera…" : "Enable camera preview"}</button>}
      </div>
      <div className="liveness-heading"><div><h3>Liveness guidance</h3><p>Mark each instruction after you complete it. These checks are not automatically detected.</p></div><b>{completed.length}/4</b></div>
      <div className="liveness-steps">{steps.map((step,index)=><button key={step} className={completed.includes(index) ? "liveness-step done" : "liveness-step"} onClick={()=>toggleStep(index)}><span>{completed.includes(index) ? <CheckCircle2 size={19}/> : <Circle size={19}/>}</span><b>{step}</b><small>{completed.includes(index) ? "Marked complete" : "Tap when ready"}</small></button>)}</div>
      <button className="primary-button full-button" disabled={completed.length !== 4||verificationStatus==="verified"||verificationStatus==="pending"} onClick={()=>setShowReview(true)}>Request manual review</button>
      {verificationStatus==="pending"&&<div className="review-result"><CheckCircle2 size={20}/><div><b>Review request submitted</b><p>A moderator must review this request and update your account. No verified badge is issued automatically.</p></div></div>}
      {submitError&&<p className="verification-error">{submitError}</p>}
      {showReview&&<div className="review-result"><div><b>Submit a manual review request?</b><p>The self-checklist does not prove liveness. Your request will remain pending until a moderator reviews it.</p><button className="primary-button" disabled={submitting} onClick={()=>void requestReview()}>{submitting?"Submitting…":"Submit review request"}</button></div></div>}
      {verificationStatus==="verified"&&<div className="review-result"><CheckCircle2 size={20}/><div><b>Your account is verified</b><p>You can use verified-only matching.</p></div></div>}
      {showReview && <div className="review-result"><CheckCircle2 size={20}/><div><b>Preview checklist completed</b><p>This is not identity verification and no verified badge has been issued. A trusted verification provider and secure review service must be connected before launch.</p></div></div>}
      {isStaff&&<section className="panel verification-review-queue"><h3>Moderator review queue</h3>{pending.length?pending.map(item=><div className="blocked-user-row" key={item.id}><div><b>{item.user_id}</b><small>{new Date(item.created_at).toLocaleString()}</small></div><button className="secondary-button" onClick={()=>void reviewRequest(item.id,"verified")}>Approve</button><button className="secondary-button" onClick={()=>void reviewRequest(item.id,"rejected")}>Reject</button></div>):<p>No pending verification requests.</p>}</section>}
      <div className="verification-disclaimer"><BadgeCheck size={17}/><p><b>Important:</b> A camera preview or self-marked liveness checklist cannot confirm a person's age, identity or gender. Final verification requires a compliant provider and human appeal/review path.</p></div>
    </section>
  </div>;
}
