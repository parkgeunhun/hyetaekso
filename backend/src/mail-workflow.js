import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto';
import {ApiError,digest,invalid,matchesPassword,passwordHash,rateLimit,readJson,text,token} from './security.js';
import {replace} from './records.js';

const mailFailure=()=>new ApiError(503,'mail_unavailable','메일 발송 설정과 연결 상태를 확인해 주세요.');
const missing=()=>new ApiError(404,'not_found','항목을 찾을 수 없습니다.');
function email(value) {
  const result=text(value,'이메일',254).toLowerCase();
  if(!/^[^\s<>@]+@[^\s<>@.]+(?:\.[^\s<>@.]+)+$/.test(result))throw invalid('이메일 주소를 확인해 주세요.');
  return result;
}
function key(env) {
  if(!/^[0-9a-f]{64}$/i.test(env.SMTP_CONFIG_KEY||''))throw new ApiError(503,'mail_key_required','서버의 메일 설정 암호화 키가 필요합니다.');
  return Buffer.from(env.SMTP_CONFIG_KEY,'hex');
}
function seal(secret,env) {
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(env),iv);
  const data=Buffer.concat([cipher.update(secret,'utf8'),cipher.final()]);
  return [iv,cipher.getAuthTag(),data].map(x=>x.toString('base64')).join('.');
}
function open(value,env) {
  const [iv,tag,data]=value.split('.').map(x=>Buffer.from(x,'base64'));
  const decipher=createDecipheriv('aes-256-gcm',key(env),iv);
  decipher.setAuthTag(tag);return Buffer.concat([decipher.update(data),decipher.final()]).toString('utf8');
}
async function settings(db) {
  const [row]=await db.all("SELECT value FROM settings WHERE id='smtp_config'");
  return row?JSON.parse(row.value):null;
}
async function deliver(db,env,msg) {
  if(typeof env.SEND_MAIL!=='function')throw mailFailure();
  const cfg=await settings(db);
  const smtp=cfg?{...cfg,password:cfg.secret?open(cfg.secret,env):''}:null;
  try{await env.SEND_MAIL(smtp,msg);}catch{throw mailFailure();}
}
async function issue(db,env,owner,purpose,address) {
  const value=token(),id=digest(value);
  await db.run('INSERT INTO confirmation_tokens(id,owner_id,purpose,address,expires_at) VALUES(?,?,?,?,?)',[id,owner,purpose,address,Date.now()+15*60000]);
  const dest=new URL('/verify',env.APP_ORIGIN);dest.hash=new URLSearchParams({purpose,token:value}).toString();
  try{await deliver(db,env,{to:address,subject:'혜택소 계정 확인',body:'요청하신 계정 변경을 15분 안에 확인해 주세요.\n'+dest.href});}
  catch(e){await db.run('DELETE FROM confirmation_tokens WHERE id=?',[id]);throw e;}
}
export async function recoveryApi(request,db,env,action,current=null) {
  if(request.method!=='POST')throw missing();
  await rateLimit(db,request,'recovery-'+action,8,900000);
  const input=await readJson(request,4000);
  if(action==='member-reset'||action==='admin-reset') {
    if(typeof env.SEND_MAIL!=='function')throw mailFailure();
    let owner,address;
    if(action==='member-reset'){
      address=email(input?.email);[owner]=await db.all('SELECT id FROM customer_members WHERE email=? AND blocked=0',[address]);
    }else{
      const username=text(input?.username,'관리자 아이디',80);
      [owner]=await db.all('SELECT a.id,r.email FROM accounts a LEFT JOIN staff_recovery r ON r.account_id=a.id WHERE a.username=?',[username]);
      address=owner?.email||(username===env.ADMIN_USERNAME?env.ADMIN_RECOVERY_EMAIL:null);
    }
    if(owner&&address)await issue(db,env,owner.id,action,address).catch(()=>{});
    return {message:'등록된 복구 주소가 있으면 확인 메일을 발송합니다.'};
  }
  if(action==='member-email'||action==='staff-email') {
    if(!current)throw new ApiError(401,'login_required','로그인이 필요합니다.');
    const member=action==='member-email';
    const [owner]=member?await db.all('SELECT id,password_hash FROM customer_members WHERE id=?',[current.id]):
      await db.all('SELECT id,password_hash FROM accounts WHERE username=?',[current.username]);
    if(typeof input?.password!=='string'||input.password.length>128||!await matchesPassword(input.password,owner?.password_hash))throw new ApiError(403,'invalid_password','현재 비밀번호를 확인해 주세요.');
    const address=email(input.email);await issue(db,env,owner.id,action,address);
    return {message:'새 이메일 주소에서 확인 링크를 열어 주세요.'};
  }
  if(action!=='confirm')throw missing();
  if(!/^[a-f0-9]{64}$/.test(input?.token??''))throw invalid('확인 링크가 유효하지 않습니다.');
  const id=digest(input.token),now=Date.now();
  return db.transaction(async()=>{
    await db.run('UPDATE confirmation_tokens SET id=id WHERE id=?',[id]);
    const [item]=await db.all('SELECT * FROM confirmation_tokens WHERE id=? AND expires_at>?',[id,now]);
    if(!item)throw invalid('확인 링크가 만료되었거나 이미 사용되었습니다.');
    if(item.purpose==='member-reset'||item.purpose==='admin-reset'){
      if(typeof input.password!=='string'||input.password.length<10||input.password.length>128)throw invalid('새 비밀번호를 10~128자로 입력해 주세요.');
      const hash=await passwordHash(input.password);
      if(item.purpose==='member-reset'){
        const [owner]=await db.all('SELECT email,blocked FROM customer_members WHERE id=?',[item.owner_id]);
        if(!owner||owner.email!==item.address||owner.blocked)throw invalid('계정 정보가 변경되었습니다.');
        await db.run('UPDATE customer_members SET password_hash=? WHERE id=?',[hash,item.owner_id]);
        await db.run('DELETE FROM customer_sessions WHERE member_id=?',[item.owner_id]);
      }else{
        const [owner]=await db.all('SELECT a.username,r.email FROM accounts a LEFT JOIN staff_recovery r ON r.account_id=a.id WHERE a.id=?',[item.owner_id]);
        if(!owner||(owner.email||(owner.username===env.ADMIN_USERNAME?env.ADMIN_RECOVERY_EMAIL:null))!==item.address)throw invalid('복구 이메일이 변경되었습니다.');
        await db.run('UPDATE accounts SET password_hash=? WHERE id=?',[hash,item.owner_id]);
        await db.run('DELETE FROM sessions WHERE account_id=?',[item.owner_id]);
      }
    }else if(item.purpose==='member-email'){
      await db.run('UPDATE customer_members SET email=? WHERE id=? AND blocked=0',[item.address,item.owner_id]);
      await db.run('DELETE FROM customer_sessions WHERE member_id=?',[item.owner_id]);
    }else if(item.purpose==='staff-email'){
      await db.run('DELETE FROM staff_recovery WHERE account_id=?',[item.owner_id]);
      await db.run('INSERT INTO staff_recovery(account_id,email) VALUES(?,?)',[item.owner_id,item.address]);
    }else throw invalid('요청 형식을 확인해 주세요.');
    await db.run('DELETE FROM confirmation_tokens WHERE owner_id=? AND purpose=?',[item.owner_id,item.purpose]);
    return {message:'계정 변경이 완료되었습니다.'};
  });
}
export async function mailAdmin(request,env,db,action,id,actor) {
  const method=request.method;
  if(action==='mail-settings') {
    const old=await settings(db);
    if(id==='test'&&method==='POST') {
      await rateLimit(db,request,'admin-smtp-test',5,900000);
      const [account]=await db.all('SELECT r.email FROM staff_recovery r JOIN accounts a ON a.id=r.account_id WHERE a.username=?',[actor]);
      const address=account?.email||(actor===env.ADMIN_USERNAME?env.ADMIN_RECOVERY_EMAIL:null);
      if(!address)throw invalid('관리자 계정에서 복구 이메일을 먼저 확인해 주세요.');
      await deliver(db,env,{to:address,subject:'혜택소 SMTP 발송 확인',body:'관리자 설정에서 요청한 발송 테스트입니다.'});
      return {ok:true};
    }
    if(id)throw missing();
    if(method==='GET')return {host:old?.host??'',port:old?.port??587,user:old?.user??'',from:old?.from??'',hasPassword:!!old?.secret,environmentConfigured:!!env.SMTP_FROM,canSend:typeof env.SEND_MAIL==='function'};
    if(method==='PUT') {
      const input=await readJson(request,5000),host=text(input?.host,'SMTP 서버',253).toLowerCase();
      if(!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(host))throw invalid('SMTP 서버 이름을 확인해 주세요.');
      const port=Number(input.port);if(![465,587].includes(port))throw invalid('SMTP 포트를 확인해 주세요.');
      const user=text(input.user??'','SMTP 사용자',254,false),from=email(input.from);
      if(!input.password&&old?.secret&&(host!==old.host||user!==old.user))throw invalid('서버 또는 사용자가 바뀌면 비밀번호를 다시 입력해 주세요.');
      const secret=input.password?seal(text(input.password,'SMTP 비밀번호',512),env):old?.secret??'';
      await replace(db,'settings','smtp_config',{value:JSON.stringify({host,port,user,from,secret})});return {ok:true};
    }
  }
  if(action==='staff-password'&&method==='POST') {
    await rateLimit(db,request,'admin-change-password',6,900000);
    const input=await readJson(request,3000),[owner]=await db.all('SELECT id,password_hash FROM accounts WHERE username=?',[actor]);
    if(typeof input?.currentPassword!=='string'||input.currentPassword.length>128||!await matchesPassword(input.currentPassword,owner?.password_hash))throw new ApiError(403,'invalid_password','현재 비밀번호를 확인해 주세요.');
    if(typeof input.newPassword!=='string'||input.newPassword.length<10||input.newPassword.length>128)throw invalid('새 비밀번호 길이를 확인해 주세요.');
    const [recovery]=await db.all('SELECT email FROM staff_recovery WHERE account_id=?',[owner.id]);
    const address=recovery?.email||(actor===env.ADMIN_USERNAME?env.ADMIN_RECOVERY_EMAIL:null);
    if(address){
      await issue(db,env,owner.id,'admin-reset',address);
      return {confirmEmail:true,message:'복구 이메일의 확인 링크에서 새 비밀번호를 설정해 주세요.'};
    }
    const hash=await passwordHash(input.newPassword);
    await db.transaction(async()=>{const result=await db.run('UPDATE accounts SET password_hash=? WHERE id=? AND password_hash=?',[hash,owner.id,owner.password_hash]);if(!(result.affectedRows??result.changes))throw invalid('다시 로그인해 주세요.');await db.run('DELETE FROM sessions WHERE account_id=?',[owner.id]);});return {ok:true};
  }
  if(action==='mail-send'&&method==='POST') {
    await rateLimit(db,request,'admin-send-mail',30,3600000);
    const input=await readJson(request,50000),[row]=await db.all('SELECT id,email FROM leads WHERE id=?',[id??'']);
    if(!row?.email)throw invalid('상담에 등록된 이메일이 필요합니다.');
    const recipient=email(row.email),subject=text(input?.subject,'제목',200),body=text(input?.body,'본문',8000);
    const key=text(input?.requestId,'발송 요청',64);
    if(!/^[\da-f-]{36}$/i.test(key)||/[\r\n]/.test(subject))throw invalid('발송 요청을 확인해 주세요.');
    try{await db.run('INSERT INTO outgoing_mail(id,lead_id,recipient,subject,body,actor,state,created_at) VALUES(?,?,?,?,?,?,?,?)',[key,row.id,recipient,subject,body,actor,'sending',Date.now()]);}
    catch(error){const [previous]=await db.all('SELECT * FROM outgoing_mail WHERE id=?',[key]);if(!previous)throw error;
      if(previous.actor!==actor||previous.lead_id!==id||previous.subject!==subject||previous.body!==body)throw invalid('새 발송 요청이 필요합니다.');
      if(previous.state!=='sent')throw new ApiError(409,'mail_pending','발송 기록에서 상태를 확인해 주세요.');return {sent:true};}
    try{await deliver(db,env,{to:recipient,subject,body});}
    catch(e){await db.run("UPDATE outgoing_mail SET state='failed' WHERE id=?",[key]);throw e;}
    await db.run("UPDATE outgoing_mail SET state='sent' WHERE id=?",[key]);return {sent:true};
  }
  if(action==='mail-history'){
    if(method==='GET'&&!id)return db.all('SELECT * FROM outgoing_mail ORDER BY created_at DESC LIMIT 300');
    if(method==='PATCH'&&id){const input=await readJson(request,1000);if(typeof input?.archived!=='boolean')throw invalid('상태를 확인해 주세요.');await db.run('UPDATE outgoing_mail SET deleted_at=? WHERE id=?',[input.archived?Date.now():null,id]);return {ok:true};}
    if(method==='DELETE'&&id){await db.run('DELETE FROM outgoing_mail WHERE id=? AND deleted_at IS NOT NULL',[id]);return {ok:true};}
  }
  throw missing();
}
