import { ApiError, digest, invalid, matchesPassword, passwordHash, rateLimit, readJson, text, token } from './security.js';

const lifetime=8*3600;
const memberFields='m.id,m.name,m.phone,m.email,m.blocked,m.created_at';
const leadFields='l.receipt,l.service,l.name,l.phone,l.email,l.details,l.status,l.created_at,l.quote';

function emailAddress(value) {
  const email=text(value,'이메일',254).toLowerCase();
  if(!/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) throw invalid('이메일 주소를 확인해 주세요.');
  return email;
}
function phoneNumber(value) {
  const phone=text(value,'휴대폰 번호',20).replace(/[\s-]/g,'');
  if(!/^01[016789]\d{7,8}$/.test(phone)) throw invalid('휴대폰 번호를 확인해 주세요.');
  return phone;
}
function passwordValue(value,minimum=1) {
  if(typeof value!=='string'||value.length<minimum||value.length>128) throw invalid('비밀번호 길이를 확인해 주세요.');
  return value;
}
function sessionCookie(value,seconds,env) {
  return 'hyetaekso_member='+value+'; Path=/api; HttpOnly; SameSite=Strict; Max-Age='+seconds+(env.LOCAL_DEV?'':'; Secure');
}
export async function memberSession(request,db) {
  const key=request.headers.get('cookie')?.match(/(?:^|;\s*)hyetaekso_member=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(!key) return null;
  const [row]=await db.all('SELECT '+memberFields+',s.id AS session_id FROM customer_sessions s JOIN customer_members m ON m.id=s.member_id WHERE s.id=? AND s.expires_at>? AND m.blocked=0',[digest(key),Date.now()]);
  return row??null;
}
export const guestLifetime=30*86400;
export function guestSession(request) {
  return request.headers.get('cookie')?.match(/(?:^|;\s*)hyetaekso_guest=([a-f0-9]{64})(?:;|$)/)?.[1]??null;
}
export async function applicationDocument(request,db,receipt) {
  const member=await memberSession(request,db),guest=guestSession(request);
  const [row]=await db.all('SELECT '+leadFields+' FROM leads l WHERE l.receipt=? AND NOT EXISTS(SELECT 1 FROM lead_trash t WHERE t.lead_id=l.id) AND (EXISTS(SELECT 1 FROM customer_applications a WHERE a.lead_id=l.id AND a.member_id=?) OR EXISTS(SELECT 1 FROM guest_applications g WHERE g.lead_id=l.id AND g.session_hash=? AND g.expires_at>?))',[text(receipt,'신청번호',64),member?.id??'',guest?digest(guest):'',Date.now()]);
  if(!row)throw missing();
  return row;
}
function profile(member) {
  return {id:member.id,name:member.name,phone:member.phone,email:member.email};
}
async function signIn(db,env,member,previous) {
  if(previous) await db.run('DELETE FROM customer_sessions WHERE id=?',[previous.session_id]);
  const secret=token();
  await db.run('INSERT INTO customer_sessions(id,member_id,expires_at) VALUES(?,?,?)',[digest(secret),member.id,Date.now()+lifetime*1000]);
  return Response.json(profile(member),{headers:{'Set-Cookie':sessionCookie(secret,lifetime,env),'Cache-Control':'no-store'}});
}
const missing=()=>new ApiError(404,'not_found','요청한 항목을 찾을 수 없습니다.');
const noLogin=()=>new ApiError(401,'member_login_required','회원 로그인이 필요합니다.');
export async function memberApi(request,env,db,action,id) {
  const {method}=request;
  const current=await memberSession(request,db);
  if(action==='session'&&method==='GET'&&!id) return {member:current?profile(current):null};
  if((action==='register'||action==='login')&&method==='POST'&&!id) {
    await rateLimit(db,request,'customer-'+action,action==='register'?6:12,900000);
    const input=await readJson(request,6000);
    if(!input||typeof input!=='object') throw invalid('입력을 확인해 주세요.');
    const email=emailAddress(input.email);
    if(action==='register') {
      if(input.consent!==true) throw invalid('개인정보 처리에 동의해 주세요.');
      const member={id:crypto.randomUUID(),email,name:text(input.name,'이름',80),phone:phoneNumber(input.phone)};
      const hash=await passwordHash(passwordValue(input.password,10));
      return db.transaction(async()=>{
        try {await db.run('INSERT INTO customer_members(id,email,name,phone,password_hash,created_at) VALUES(?,?,?,?,?,?)',[member.id,email,member.name,member.phone,hash,Date.now()]);}
        catch(error){if(/duplicate|unique constraint/i.test(error.message)) throw new ApiError(409,'registration_conflict','가입 정보를 확인해 주세요.');throw error;}
        return signIn(db,env,member,current);
      });
    }
    const [member]=await db.all('SELECT * FROM customer_members WHERE email=?',[email]);
    if(!await matchesPassword(passwordValue(input.password),member?.password_hash)||!member||member.blocked) throw new ApiError(401,'invalid_credentials','로그인 정보를 확인해 주세요.');
    return db.transaction(()=>signIn(db,env,member,current));
  }
  if(!current) throw noLogin();
  if(action==='logout'&&method==='POST'&&!id) {
    await db.run('DELETE FROM customer_sessions WHERE id=?',[current.session_id]);
    return Response.json({ok:true},{headers:{'Set-Cookie':sessionCookie('',0,env),'Cache-Control':'no-store'}});
  }
  if(action==='profile'&&method==='PATCH'&&!id) {
    const input=await readJson(request,3000);
    const name=text(input?.name,'이름',80),phone=phoneNumber(input?.phone);
    await db.run('UPDATE customer_members SET name=?,phone=? WHERE id=?',[name,phone,current.id]);
    return profile({...current,name,phone});
  }
  if(action==='password'&&method==='POST'&&!id) {
    await rateLimit(db,request,'member-password',6,900000);
    const input=await readJson(request,3000);
    const [row]=await db.all('SELECT password_hash FROM customer_members WHERE id=?',[current.id]);
    if(!await matchesPassword(passwordValue(input?.currentPassword),row?.password_hash)) throw new ApiError(403,'invalid_password','현재 비밀번호를 확인해 주세요.');
    const hash=await passwordHash(passwordValue(input?.newPassword,10));
    return db.transaction(async()=>{
      const res=await db.run('UPDATE customer_members SET password_hash=? WHERE id=? AND password_hash=?',[hash,current.id,row.password_hash]);
      if(!(res.affectedRows??res.changes)) throw new ApiError(409,'changed','다시 로그인해 주세요.');
      await db.run('DELETE FROM customer_sessions WHERE member_id=?',[current.id]);
      return signIn(db,env,current,null);
    });
  }
  if(action==='applications'&&method==='GET') {
    const sql='SELECT '+leadFields+' FROM customer_applications a JOIN leads l ON a.lead_id=l.id WHERE a.member_id=? AND NOT EXISTS(SELECT 1 FROM lead_trash t WHERE t.lead_id=l.id)';
    if(id){const [row]=await db.all(sql+' AND l.receipt=?',[current.id,id]);if(!row)throw missing();return row;}
    return db.all(sql+' ORDER BY l.created_at DESC',[current.id]);
  }
  if(action==='messages'&&method==='GET'&&!id) return db.all('SELECT id,subject,body,created_at,read_at FROM customer_messages WHERE member_id=? ORDER BY created_at DESC',[current.id]);
  if(action==='messages'&&method==='PATCH'&&id) {
    const [row]=await db.all('SELECT id FROM customer_messages WHERE id=? AND member_id=?',[id,current.id]);
    if(!row)throw missing();
    await db.run('UPDATE customer_messages SET read_at=COALESCE(read_at,?) WHERE id=? AND member_id=?',[Date.now(),id,current.id]);return {ok:true};
  }
  throw missing();
}
export async function memberAdmin(request,db,action,id,actor) {
  const {method}=request;
  if(action==='members'&&!id&&method==='GET') {
    const term=(new URL(request.url).searchParams.get('q')||'').slice(0,100);
    return db.all('SELECT '+memberFields+' FROM customer_members m WHERE m.name LIKE ? OR m.email LIKE ? OR m.phone LIKE ? ORDER BY m.created_at DESC LIMIT 200',Array(3).fill('%'+term+'%'));
  }
  if(action==='members'&&id) {
    const [member]=await db.all('SELECT '+memberFields+' FROM customer_members m WHERE m.id=?',[id]);if(!member)throw missing();
    if(method==='GET') return {member,notes:await db.all('SELECT * FROM customer_notes WHERE member_id=? ORDER BY created_at DESC',[id]),applications:await db.all('SELECT l.id,l.receipt,l.service,l.status FROM leads l JOIN customer_applications a ON a.lead_id=l.id WHERE a.member_id=? ORDER BY l.created_at DESC',[id])};
    if(method==='PATCH') {
      const input=await readJson(request,1000);
      if(typeof input?.blocked!=='boolean')throw invalid('회원 상태를 확인해 주세요.');
      await db.transaction(async()=>{await db.run('UPDATE customer_members SET blocked=? WHERE id=?',[input.blocked?1:0,id]);if(input.blocked)await db.run('DELETE FROM customer_sessions WHERE member_id=?',[id]);});return {ok:true};
    }
    if(method==='DELETE') {await db.run('DELETE FROM customer_members WHERE id=?',[id]);return {ok:true};}
  }
  if(action==='member-notes'&&id){
    if(method==='POST'){const input=await readJson(request,16000);const note=text(input?.body,'메모',3000);
      if(!(await db.all('SELECT id FROM customer_members WHERE id=?',[id])).length)throw missing();
      await db.run('INSERT INTO customer_notes(id,member_id,author,body,created_at) VALUES(?,?,?,?,?)',[crypto.randomUUID(),id,actor,note,Date.now()]);return {ok:true};}
    if(method==='PATCH'){const input=await readJson(request,16000);await db.run('UPDATE customer_notes SET body=? WHERE id=?',[text(input?.body,'메모',3000),id]);return {ok:true};}
    if(method==='DELETE'){await db.run('DELETE FROM customer_notes WHERE id=?',[id]);return {ok:true};}
  }
  if(action==='member-messages'&&id&&method==='POST') {
    const input=await readJson(request,20000);if(!(await db.all('SELECT id FROM customer_members WHERE id=?',[id])).length)throw missing();
    await db.run('INSERT INTO customer_messages(id,member_id,subject,body,created_at) VALUES(?,?,?,?,?)',[crypto.randomUUID(),id,text(input?.subject,'제목',200),text(input?.body,'메시지',4000),Date.now()]);return {ok:true};
  }
  throw missing();
}
