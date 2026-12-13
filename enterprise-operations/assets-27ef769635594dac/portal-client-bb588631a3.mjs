// The native app owns authentication. Only reviewed portal operations cross this bridge.
export function portalClient(project,key,options){
 if(location.hash||new URL(location.href).searchParams.has('apply')||!window.ReactNativeWebView||!navigator.userAgent.includes('JUNIKUOperator/1'))
  return globalThis.supabase.createClient(project,key,options);
 const pending=new Map(),listeners=new Set(),doc=crypto.randomUUID();
 let ready;
 const handshake=new Promise(resolve=>{ready=resolve;});
 window.junikuPortalReady=ready;
 if(window.junikuPortalCapability)ready(window.junikuPortalCapability);
 window.junikuPortalReply=(target,id,result)=>{
  if(target!==doc||!pending.has(id))return;
  const {finish,timer}=pending.get(id);pending.delete(id);clearTimeout(timer);
  if(result.error&&result.status){
   const detail=result.error.detail;
   result.error.context=new Response(JSON.stringify(detail??{}),{status:result.status});
  }
  finish(result);
 };
 async function call(op,name='',args={}){
  const id=crypto.randomUUID();
  return new Promise(finish=>{
   const timer=setTimeout(()=>{pending.delete(id);finish({data:{},error:{message:'通信を確認できませんでした。'}});},45000);
   pending.set(id,{finish,timer});
   void handshake.then(capability=>{if(pending.has(id))window.ReactNativeWebView.postMessage(JSON.stringify({project,capability,doc,id,op,name,args}));});
  });
 }
 return {rpc:(name,args)=>call('rpc',name,args),functions:{invoke:(name,{body}={})=>call('invoke',name,body)},
  auth:{getSession:()=>call('session'),getUser:()=>call('user'),
   onAuthStateChange:cb=>{listeners.add(cb);return {data:{subscription:{unsubscribe:()=>listeners.delete(cb)}}};},
   signOut:()=>call('close'),signInWithPassword:()=>call('session'),
   mfa:{getAuthenticatorAssuranceLevel:()=>call('assurance'),listFactors:()=>call('factors'),
    challengeAndVerify:async args=>{const r=await call('verify','',args);if(!r.error){
     const {data}=await call('session');for(const cb of listeners)cb('MFA_CHALLENGE_VERIFIED',data.session);
    }return r;}}
  }};
}
