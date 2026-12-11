import type { Sensors } from './types';
export type RobotMessage = {type:string; [key:string]:any};
type Callbacks = { onStatus:(s:boolean)=>void; onSensors:(s:Sensors)=>void; onSay:(s:string)=>void; onFrame:(url:string)=>void };
export class RobotSocket {
  private ws: WebSocket|null = null; private timer: ReturnType<typeof setTimeout>|null = null; private stopped=false; private currentUrl=''; private callbacks:Callbacks; private frameUrl='';
  constructor(callbacks:Callbacks){this.callbacks=callbacks;}
  connect(url:string){this.currentUrl=url.trim();this.stopped=false;this.open();}
  private open(){ if(this.stopped||!this.currentUrl)return; try { const ws=new WebSocket(this.currentUrl); this.ws=ws; ws.binaryType='arraybuffer'; ws.onopen=()=>this.callbacks.onStatus(true); ws.onmessage=(ev)=>{ if(typeof ev.data==='string'){try{const j=JSON.parse(ev.data);if(j.type==='sensors')this.callbacks.onSensors(j);if(j.type==='say')this.callbacks.onSay(j.text||'');}catch{}} else if(ev.data instanceof ArrayBuffer){const b=new Uint8Array(ev.data);if(b[0]===2){const blob=new Blob([b.slice(1)],{type:'image/jpeg'});const u=URL.createObjectURL(blob);this.callbacks.onFrame(u);if(this.frameUrl)URL.revokeObjectURL(this.frameUrl);this.frameUrl=u;}}}; ws.onerror=()=>{}; ws.onclose=()=>{this.callbacks.onStatus(false);if(!this.stopped)this.timer=setTimeout(()=>this.open(),1800);}; }catch{this.callbacks.onStatus(false);this.timer=setTimeout(()=>this.open(),2500);} }
  send(message:RobotMessage){if(this.ws?.readyState===WebSocket.OPEN)this.ws.send(JSON.stringify(message));}
  stop(){this.send({type:'stop'});}
  disconnect(){this.stopped=true;if(this.timer)clearTimeout(this.timer);this.stop();this.ws?.close();this.ws=null;this.callbacks.onStatus(false);if(this.frameUrl)URL.revokeObjectURL(this.frameUrl);}
}
