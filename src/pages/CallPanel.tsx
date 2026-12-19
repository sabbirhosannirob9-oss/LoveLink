import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, Mic, MicOff, PhoneOff, ShieldCheck, Volume2, X } from "lucide-react";

type CallPanelProps = { mode: "voice" | "video"; onClose: () => void };

export default function CallPanel({ mode, onClose }: CallPanelProps) {
  const [stream,setStream] = useState<MediaStream|null>(null);
  const [status,setStatus] = useState("Ready to request device access");
  const [micOn,setMicOn] = useState(true);
  const [cameraOn,setCameraOn] = useState(mode==="video");
  const [seconds,setSeconds] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) videoRef.current.srcObject = stream;
  },[stream]);
  useEffect(() => {
    if (!stream) return;
    const timer = window.setInterval(() => setSeconds(v=>v+1),1000);
    return () => window.clearInterval(timer);
  },[stream]);
  useEffect(() => () => stream?.getTracks().forEach(track=>track.stop()),[stream]);

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia) { setStatus("Camera and microphone access require HTTPS and a supported browser."); return; }
    try {
      const media = await navigator.mediaDevices.getUserMedia({audio:true,video:mode==="video"});
      setStream(media);
      setStatus("Device access granted · waiting for call service");
    } catch {
      setStatus("Permission denied or device unavailable. Check browser permissions and try again.");
    }
  };
  const toggleMic = () => {
    const next=!micOn; setMicOn(next);
    stream?.getAudioTracks().forEach(track=>track.enabled=next);
  };
  const toggleCamera = () => {
    const next=!cameraOn; setCameraOn(next);
    stream?.getVideoTracks().forEach(track=>track.enabled=next);
  };
  const close = () => { stream?.getTracks().forEach(track=>track.stop()); setStream(null); onClose(); };
  const time = String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");

  return <div className="call-backdrop" role="dialog" aria-modal="true" aria-label={mode==="video"?"Video call":"Voice call"}>
    <section className="call-panel">
      <header className="call-panel-head"><span>{mode==="video"?"Video call":"Voice call"}</span><button onClick={close} aria-label="Close call"><X size={18}/></button></header>
      <div className="call-stage">
        {mode==="video"&&stream&&<video ref={videoRef} autoPlay muted playsInline className="call-local-video"/>}
        {mode==="video"&&!stream&&<div className="call-camera-placeholder"><Camera size={34}/><span>Camera preview appears here</span></div>}
        {mode==="voice"&&<div className="call-avatar"><Volume2 size={34}/></div>}
        <b>Stranger</b><span className="call-status">{status}</span><small>{time}</small>
      </div>
      <div className="call-notice"><ShieldCheck size={15}/> Your device media stays local in this preview. No remote participant is connected.</div>
      <div className="call-controls">
        <button onClick={toggleMic} disabled={!stream} aria-label={micOn?"Mute microphone":"Unmute microphone"}>{micOn?<Mic size={19}/>:<MicOff size={19}/>}<small>{micOn?"Mute":"Unmute"}</small></button>
        {mode==="video"&&<button onClick={toggleCamera} disabled={!stream} aria-label={cameraOn?"Turn camera off":"Turn camera on"}>{cameraOn?<Camera size={19}/>:<CameraOff size={19}/>}<small>{cameraOn?"Camera off":"Camera on"}</small></button>}
        {!stream&&<button onClick={start}><Mic size={19}/><small>Allow devices</small></button>}
        <button className="call-end" onClick={close}><PhoneOff size={19}/><small>End</small></button>
      </div>
      <p className="call-service-note">Live voice/video requires a signaling service and WebRTC peer connection. This screen only tests local permissions and controls.</p>
    </section>
  </div>;
}
