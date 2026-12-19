import { useEffect, useRef, useState } from "react";
import { BadgeCheck, Camera, CheckCircle2, Circle, ShieldCheck, Video, XCircle } from "lucide-react";

const steps = ["Face centered", "Blink naturally", "Look left", "Look right"];

export default function VerificationPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraState, setCameraState] = useState<"idle" | "starting" | "ready" | "error">("idle");
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState<number[]>([]);
  const [showReview, setShowReview] = useState(false);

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
  useEffect(() => () => streamRef.current?.getTracks().forEach(track => track.stop()), []);

  const toggleStep = (index: number) => {
    setCompleted(current => current.includes(index) ? current.filter(x => x !== index) : [...current, index]);
  };

  return <div className="narrow-page verification-page">
    <div className="page-heading"><div className="eyebrow">TRUST & AUTHENTICITY</div><h1>Profile verification</h1><p>A transparent preview of the future liveness review process.</p></div>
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
      <button className="primary-button full-button" disabled={completed.length !== 4} onClick={()=>setShowReview(true)}>Review my progress</button>
      {showReview && <div className="review-result"><CheckCircle2 size={20}/><div><b>Preview checklist completed</b><p>This is not identity verification and no verified badge has been issued. A trusted verification provider and secure review service must be connected before launch.</p></div></div>}
      <div className="verification-disclaimer"><BadgeCheck size={17}/><p><b>Important:</b> A camera preview or self-marked liveness checklist cannot confirm a person's age, identity or gender. Final verification requires a compliant provider and human appeal/review path.</p></div>
    </section>
  </div>;
}
