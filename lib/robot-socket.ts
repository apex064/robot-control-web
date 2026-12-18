import type { Sensors } from './types';
export type RobotMessage = {type:string; [key:string]:any};
type Callbacks = { onStatus:(s:boolean)=>void; onSensors:(s:Sensors)=>void; onSay:(s:string)=>void; onFrame:(url:string)=>void };
export class RobotSocket {
  private timer: ReturnType<typeof setTimeout>|null = null; private stopped=false; private token=''; private callbacks:Callbacks; private pendingControl:{message:RobotMessage;sequence:number}|null=null; private controlBusy=false; private lastSay=''; private sequence=Date.now()*1000;
  constructor(callbacks:Callbacks){this.callbacks=callbacks;}
  connect(token:string){this.token=token.trim();this.stopped=false;void this.poll();}
  private async request(path:string,body?:Record<string,unknown>){return fetch(path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${this.token}`,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store'});}
  private nextSequence(){this.sequence+=1;return this.sequence;}
  private async poll(){if(this.stopped)return;let delay=500;try{const response=await this.request('/api/robot?kind=state');if(!response.ok)throw new Error('relay unavailable');const state=await response.json();const active=Boolean(state&&Date.now()-state.relay_t<2500);this.callbacks.onStatus(active);if(active){this.callbacks.onSensors(state);if(state.say&&state.say!==this.lastSay){this.lastSay=state.say;this.callbacks.onSay(state.say);}}}catch{this.callbacks.onStatus(false);delay=1000;}if(!this.stopped)this.timer=setTimeout(()=>void this.poll(),delay);}
  private async flushControl(){if(this.stopped||this.controlBusy||!this.pendingControl)return;const control=this.pendingControl;this.pendingControl=null;this.controlBusy=true;try{const response=await this.request('/api/robot',{kind:'command',message:control.message,sequence:control.sequence});if(!response.ok)this.callbacks.onStatus(false);}catch{this.callbacks.onStatus(false);}finally{this.controlBusy=false;if(this.pendingControl)void this.flushControl();}}
  send(message:RobotMessage){if(this.stopped||!this.token)return;const sequence=this.nextSequence();if(message.type==='cmd'){this.pendingControl={message,sequence};void this.flushControl();return;}if(message.type==='stop')this.pendingControl=null;void this.request('/api/robot',{kind:'action',message,sequence}).catch(()=>this.callbacks.onStatus(false));}
  stop(){this.send({type:'stop'});}
  disconnect(){this.stop();this.stopped=true;if(this.timer)clearTimeout(this.timer);this.callbacks.onStatus(false);}
}
