// Recheck only read access. Never replay a command or replace an open form.
export function watchAccess({active,read,denied,allowed,win=window,doc=document}) {
  let sequence=0, pending=false;
  async function check(){
    if(doc.hidden || pending)return;
    const identity=active();
    if(identity==null)return;
    const ticket=++sequence;
    pending=true;
    const abort=new AbortController();
    const timer=win.setTimeout(()=>abort.abort(),12000);
    try {
      const result=await read(abort.signal);
      if(ticket!==sequence || identity!==active())return;
      const status=result?.error?.context?.status ?? result?.error?.status ?? result?.status;
      if([400,401,403].includes(status) || result?.error?.code==='42501')denied(status);
      else if(!result?.error && result?.data?.success===true)allowed?.();
    }catch{
      // A network failure alone does not revoke the session.
    }finally{
      win.clearTimeout(timer);
      if(ticket===sequence)pending=false;
    }
  }
  function resume(){sequence++;pending=false;void check()}
  win.setInterval(check,20000);
  win.addEventListener('online',resume);
  win.addEventListener('pageshow',e=>{if(e.persisted)resume()});
  doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)resume()});
}
