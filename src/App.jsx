import { useState, useEffect, useRef, useMemo } from "react";
import * as XLSX from "xlsx";
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";

const SB_URL = "https://yigtucvlikxeddqghtqw.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlpZ3R1Y3ZsaWt4ZWRkcWdodHF3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIyOTcwNjgsImV4cCI6MjA5Nzg3MzA2OH0.MoTdu9sYMOLIaLhCNY9Ivs3hg32MbiHoqlOMcbRpIwY";
const SBH = { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` };
const lgAll    = async () => { try { const r=await fetch(`${SB_URL}/rest/v1/students?select=*&order=updated_at.asc`,{headers:SBH}); return r.ok?r.json():[]; } catch{return[];} };
const lgSave   = async (id,data) => { try { await fetch(`${SB_URL}/rest/v1/students`,{method:"POST",headers:{...SBH,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates"},body:JSON.stringify({id,data,updated_at:new Date().toISOString()})}); } catch{} };
const lgRemove = async (id) => { try { await fetch(`${SB_URL}/rest/v1/students?id=eq.${id}`,{method:"DELETE",headers:SBH}); } catch{} };
const lgGetCfg = async (key) => { try { const r=await fetch(`${SB_URL}/rest/v1/settings?key=eq.${key}&select=value`,{headers:SBH}); const d=await r.json(); return d?.length?d[0].value:null; } catch{return null;} };
const lgSetCfg = async (key,value) => { try { await fetch(`${SB_URL}/rest/v1/settings`,{method:"POST",headers:{...SBH,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates"},body:JSON.stringify({key,value})}); } catch{} };

// ── 서버 함수(RPC) 방식: 로그인 후 받은 토큰으로만 수강생·설정을 읽고 씀. 서버 함수가 아직 없으면(lg*) 예전 방식으로 동작
const DASH={token:null,legacy:null,cfg:{},onAuth:null};
const dRpc=async(fn,args)=>{try{const r=await fetch(`${SB_URL}/rest/v1/rpc/${fn}`,{method:"POST",headers:{...SBH,"Content-Type":"application/json"},body:JSON.stringify(args||{})});let d=null;try{d=await r.json();}catch{}return{status:r.status,ok:r.ok,data:d};}catch{return{status:0,ok:false,data:null};}};
const dMissing=r=>r.status===404||(r.data&&r.data.code==="PGRST202");
const dashMode=async()=>{if(DASH.legacy===null){const r=await dRpc("sj_dash_cfg_public");DASH.legacy=dMissing(r);if(!DASH.legacy&&r.ok&&r.data&&r.data.values)DASH.cfg=r.data.values;}return DASH.legacy;};
const dAuthFail=r=>{if(r.data&&r.data.code==="auth"){DASH.token=null;if(DASH.onAuth)DASH.onAuth();return true;}return false;};
const dCall=async(fn,args)=>{const r=await dRpc(fn,{p_token:DASH.token,...args});if(dAuthFail(r))throw new Error("auth");if(!r.ok||!r.data||r.data.ok===false)throw new Error("fail");return r.data;};
const sbAll=async()=>{if(await dashMode())return lgAll();if(!DASH.token)return[];const d=await dCall("sj_dash_students");return d.rows||[];};
const sbSave=async(id,data)=>{if(await dashMode())return lgSave(id,data);await dCall("sj_dash_student_save",{p_id:id,p_data:data});};
const sbRemove=async(id)=>{if(await dashMode())return lgRemove(id);await dCall("sj_dash_student_delete",{p_id:id});};
const sbGetCfg=async(key)=>{if(await dashMode())return lgGetCfg(key);if(key==="teacher_password")return null;const v=DASH.cfg[key];return v===undefined?null:v;};
const sbSetCfg=async(key,value)=>{if(await dashMode())return lgSetCfg(key,value);await dCall("sj_dash_cfg_set",{p_key:key,p_value:value});DASH.cfg[key]=value;};
const sbLogin=async pw=>{ // 반환: "ok" | "wrong" | "locked" | "legacy"
  if(await dashMode())return"legacy";
  const r=await dRpc("sj_dash_login",{p_pw:pw});
  if(r.ok&&r.data&&r.data.ok){DASH.token=r.data.token;try{localStorage.removeItem("sj_pw");}catch{}return"ok";}
  return r.data&&r.data.code==="locked"?"locked":"wrong";};
const sbView=async id=>{ // 수강생 1명 결과서 (로그인했으면 전체, 아니면 상담기록 뺀 것)
  if(await dashMode()){const r=await fetch(`${SB_URL}/rest/v1/students?id=eq.${encodeURIComponent(id)}`,{headers:SBH});const rows=await r.json();return rows&&rows.length?rows[0]:null;}
  const r=DASH.token?await dRpc("sj_dash_student_get",{p_token:DASH.token,p_id:id}):await dRpc("sj_dash_student_view",{p_id:id});
  if(r.data&&r.data.code==="auth"){dAuthFail(r);return null;}
  return r.ok&&r.data&&r.data.ok?r.data.row:null;};
const lsGet = (k,fb=null) => { try{const v=localStorage.getItem(k);return v?JSON.parse(v):fb;}catch{return fb;} };
const lsSet = (k,v) => { try{localStorage.setItem(k,JSON.stringify(v));}catch{} };

const C = { navy:"#1A2A45",navyMid:"#243355",blue:"#2B58B8",accent:"#C8A655",accentSoft:"#F0E4C0",bg:"#F2F5FB",card:"#FFFFFF",border:"#DAE0EF",text:"#1A2A45",textMid:"#475070",textLight:"#8290B0",success:"#1E9E6B",warn:"#D97706",danger:"#DC2626",passed:"#059669" };
const CHART_COLORS = ["#2B58B8","#C8A655","#1E9E6B","#DC2626","#7C3AED","#D97706","#059669","#0EA5E9"];

const SESSIONS = [
  {id:"s1",label:"1교시",subs:[{id:"분석조닝",name:"분석조닝문제"},{id:"배치",name:"배치문제"}]},
  {id:"s2",label:"2교시",subs:[{id:"평면",name:"평면문제"}]},
  {id:"s3",label:"3교시",subs:[{id:"구조",name:"구조문제"},{id:"단면",name:"단면문제"}]},
];
const GICHUL = ["2020년 1회","2020년 2회","2021년 1회","2021년 2회","2022년 1회","2022년 2회","2023년 1회","2023년 2회","2024년 1회","2024년 2회","2025년 1회","2025년 2회","2026년 1회"];
const HW_DEFAULT = [{id:"이해",name:"이해문제",count:10},{id:"기초",name:"기초문제",count:4},{id:"집중",name:"집중문제",count:6},{id:"기출",name:"과년도 기출",count:13},{id:"심화",name:"심화문제",count:8}];
const GS = {A:5,B:4,C:3,D:2,F:1};
const WEEKDAY_KR = ["일","월","화","수","목","금","토"];
const SUBJECTS_ALL = ["분석조닝문제","배치문제","평면문제","구조문제","단면문제","전반적으로 어려움"];
const DEFAULT_PW = "0000";
const EXAM_DATE = "2026-09-12";
const INDIVIDUAL_CLASS = "개인과외";
const CLASSES_AZ = Array.from({length:26},(_,i)=>String.fromCharCode(65+i)+"반");
const DEFAULT_TEACHERS_MAP = {"A반":"신민철","B반":"이서연","C반":"전재환","D반":"이유정","E반":"전재환","F반":"최유정","G반":"전재환","H반":"이영미","I반":"전재환","J반":"이서연","K반":"이서연","L반":"이영미","M반":"전재환","N반":"신민철","O반":"신민철","P반":"이서연","Q반":"최유정","R반":"이서연","S반":"이영미","U반":"이서연","V반":"신민철"};
const DEFAULT_TEACHER_LIST = ["신민철","이서연","전재환","이유정","최유정","이영미","조소민","배기태"];

const uid = () => String(Date.now()+Math.floor(Math.random()*999999));
const pct = (v,t) => t===0?0:Math.round((v/t)*100);
const gCol = g => ({A:C.success,B:C.blue,C:C.warn,D:C.warn,F:C.danger}[g]||C.textLight);
const dayKr = ds => WEEKDAY_KR[new Date(ds).getDay()];
const allSubIds = () => SESSIONS.flatMap(s=>s.subs.map(sub=>sub.id));
const subName   = sid => SESSIONS.flatMap(s=>s.subs).find(s=>s.id===sid)?.name||sid;
const isPassed  = (subId,info) => SESSIONS.some(sess=>(info?.passedSessions||[]).includes(sess.id)&&sess.subs.some(s=>s.id===subId));
const calcHw = (sd,hwTypes) => { const types=hwTypes||HW_DEFAULT; let n=0; types.forEach(t=>{ for(let i=0;i<t.count;i++) if(sd?.hw?.[t.id]?.[i]) n++; }); return n; };
const calcAttend = att => { let out=0,absent=0,late=0,early=0,makeup=0; Object.entries(att||{}).forEach(([,s])=>{ if(s==="출석")out++; else if(s==="결석")absent++; else if(s==="지각")late++; else if(s==="조퇴")early++; else if(s==="보강")makeup++; }); return {out,absent,late,early,makeup,total:out+absent+late+early+makeup}; };
const genClassDates = (sched) => { if(!sched?.startDate) return []; const dates=[]; const start=new Date(sched.startDate),end=new Date(EXAM_DATE),wd=sched.weekday??6,holidays=new Set(sched.holidays||[]); const d=new Date(start); while(d<=end){ if(d.getDay()===wd){ const ds=d.toISOString().slice(0,10); if(!holidays.has(ds)) dates.push(ds); } d.setDate(d.getDate()+1); } return dates; };
const makeSubData = () => ({hw:{},mid:{plan:"",work:"",rank:""},final:{plan:"",work:"",rank:""},comment:""});
const makeStudent = (id,name="새 수강생") => ({ id:String(id), info:{className:"A반",name,birthYear:"",isPreArch:false,isWorking:false,passedSessions:[],goal:"",quickMemo:"",classSchedule:{weekday:6,time:"09:00",startDate:"2026-04-04",holidays:[]}}, attend:{}, subjects:Object.fromEntries(allSubIds().map(sid=>[sid,makeSubData()])), counseling:[], makeups:[] });
const hwSummary = (s,hwTypes) => { const ids=allSubIds().filter(sid=>!isPassed(sid,s.info)); if(!ids.length)return 100; const total=(hwTypes||HW_DEFAULT).reduce((a,t)=>a+t.count,0)*ids.length; return pct(ids.reduce((acc,sid)=>acc+calcHw(s.subjects[sid]||makeSubData(),hwTypes),0),total); };
const toArr = v => Array.isArray(v)?v:(v?[v]:[]);

const SEED = [
  {n:"최영주",c:"A반",p:[]},{n:"김주찬",c:"A반",p:[]},{n:"강우정",c:"A반",p:[]},{n:"이주현",c:"A반",p:[]},{n:"배민건",c:"A반",p:[]},{n:"이도경",c:"A반",p:[]},{n:"김수혜",c:"A반",p:[]},{n:"임범호",c:"A반",p:[]},{n:"권이설",c:"A반",p:[]},{n:"신희선",c:"A반",p:[]},
  {n:"이유상",c:"B반",p:[]},{n:"박난송",c:"B반",p:[]},{n:"권혁범",c:"B반",p:[]},{n:"이대원",c:"B반",p:[]},{n:"안용석",c:"B반",p:[]},
  {n:"진실환",c:"C반",p:[]},{n:"정연모",c:"C반",p:[]},{n:"조상희",c:"C반",p:[]},{n:"이연우",c:"C반",p:[]},{n:"심동혁",c:"C반",p:[]},{n:"나기주",c:"C반",p:[]},{n:"안영홍",c:"C반",p:[]},{n:"김석영",c:"C반",p:[]},{n:"허다운",c:"C반",p:[]},
  {n:"이한결",c:"D반",p:[]},{n:"박상국",c:"D반",p:[]},{n:"이현석",c:"D반",p:[]},{n:"안종원",c:"D반",p:[]},{n:"박주원",c:"D반",p:[]},{n:"송형창",c:"D반",p:[]},{n:"김민선",c:"D반",p:[]},{n:"김성경",c:"D반",p:[]},{n:"문범호",c:"D반",p:[]},{n:"노유진",c:"D반",p:[]},
  {n:"문현빈",c:"E반",p:[]},{n:"김도은",c:"E반",p:[]},{n:"정진호",c:"E반",p:["s1"]},{n:"김지나",c:"E반",p:[]},{n:"김현경",c:"E반",p:[]},{n:"이은총",c:"E반",p:[]},{n:"이종필",c:"E반",p:[]},{n:"김성록",c:"E반",p:[]},{n:"이성섭",c:"E반",p:[]},
  {n:"이호준",c:"F반",p:["s2"]},{n:"박다임",c:"F반",p:["s2"]},{n:"지영선",c:"F반",p:["s2"]},{n:"유촌호",c:"F반",p:["s2"]},{n:"양기정",c:"F반",p:["s2"]},{n:"정득화",c:"F반",p:["s2"]},{n:"사명석",c:"F반",p:["s2"]},{n:"김향환",c:"F반",p:["s2"]},
  {n:"박희은",c:"G반",p:[]},{n:"장현수",c:"G반",p:[]},{n:"홍보라",c:"G반",p:[]},{n:"박정은",c:"G반",p:[]},{n:"김종석",c:"G반",p:[]},{n:"배주현",c:"G반",p:["s2"]},{n:"권승혁",c:"G반",p:[]},{n:"이숙경",c:"G반",p:[]},{n:"박관호",c:"G반",p:[]},
  {n:"서강우",c:"H반",p:["s1","s3"]},{n:"박주석",c:"H반",p:["s1","s3"]},{n:"정소연",c:"H반",p:["s3"]},{n:"이재진",c:"H반",p:["s3"]},{n:"정상형",c:"H반",p:["s3"]},{n:"윤종경",c:"H반",p:["s1","s3"]},{n:"김경환",c:"H반",p:["s2","s3"]},
  {n:"손준혁",c:"I반",p:[]},{n:"이재명",c:"I반",p:[]},{n:"강유라",c:"I반",p:[]},{n:"전형록",c:"I반",p:[]},{n:"조준영",c:"I반",p:[]},{n:"김대민",c:"I반",p:[]},{n:"신재",c:"I반",p:[]},{n:"김고은",c:"I반",p:[]},{n:"임승유",c:"I반",p:[]},
  {n:"최호영",c:"J반",p:[]},{n:"박태우",c:"J반",p:[]},{n:"홍유진",c:"J반",p:[]},{n:"박상진",c:"J반",p:[]},{n:"배연주",c:"J반",p:[]},{n:"이성준",c:"J반",p:[]},{n:"김성민",c:"J반",p:[]},{n:"김동희",c:"J반",p:[]},
  {n:"홍성주",c:"K반",p:["s1"]},{n:"엄희용",c:"K반",p:["s1"]},{n:"허동호",c:"K반",p:["s1"]},{n:"김현준",c:"K반",p:["s1"]},{n:"박준례",c:"K반",p:["s1"]},{n:"한혜림",c:"K반",p:["s1"]},{n:"홍기",c:"K반",p:["s1"]},{n:"곽준걸",c:"K반",p:["s1"]},{n:"배은경",c:"K반",p:["s1","s2"]},{n:"김규현",c:"K반",p:["s1"]},
  {n:"조고문이",c:"L반",p:[]},{n:"심경환",c:"L반",p:[]},{n:"심원보",c:"L반",p:[]},{n:"이영복",c:"L반",p:[]},{n:"권순태",c:"L반",p:[]},{n:"유재인",c:"L반",p:[]},{n:"박성준",c:"L반",p:["s1"]},{n:"박준태",c:"L반",p:[]},{n:"정아영",c:"L반",p:["s1"]},{n:"김소원",c:"L반",p:["s1"]},
  {n:"김경특",c:"M반",p:["s1"]},{n:"박정은",c:"M반",p:[]},{n:"배병언",c:"M반",p:[]},{n:"안희라",c:"M반",p:[]},{n:"김중운",c:"M반",p:["s1"]},{n:"강현일",c:"M반",p:[]},{n:"권익모",c:"M반",p:[]},{n:"신나라",c:"M반",p:[]},
  {n:"정지혜",c:"N반",p:[]},{n:"한해정",c:"N반",p:[]},{n:"신혜윤",c:"N반",p:[]},{n:"조중원",c:"N반",p:["s1"]},{n:"김수정",c:"N반",p:[]},{n:"황유정",c:"N반",p:[]},{n:"권준호",c:"N반",p:[]},{n:"이정희",c:"N반",p:[]},{n:"박아름",c:"N반",p:[]},{n:"김종문",c:"N반",p:["s1"]},
  {n:"임은지",c:"O반",p:[]},{n:"김민준",c:"O반",p:[]},{n:"김해리",c:"O반",p:[]},{n:"이시원",c:"O반",p:[]},{n:"정유정",c:"O반",p:[]},{n:"진평화",c:"O반",p:[]},{n:"이승현",c:"O반",p:[]},{n:"이영훈",c:"O반",p:[]},{n:"강우석",c:"O반",p:[]},{n:"최성관",c:"O반",p:[]},
  {n:"서보혁",c:"P반",p:[]},{n:"이준성",c:"P반",p:[]},{n:"박재희",c:"P반",p:[]},{n:"김지은",c:"P반",p:[]},{n:"김찬",c:"P반",p:[]},{n:"김태경",c:"P반",p:[]},{n:"최순민",c:"P반",p:[]},{n:"송승후",c:"P반",p:[]},{n:"한현직",c:"P반",p:[]},{n:"김진홍",c:"P반",p:[]},
  {n:"손용훈",c:"Q반",p:[]},{n:"임재형",c:"Q반",p:[]},{n:"조한슬",c:"Q반",p:[]},{n:"박용범",c:"Q반",p:[]},{n:"최문기",c:"Q반",p:[]},{n:"정유라",c:"Q반",p:[]},{n:"심상호",c:"Q반",p:[]},{n:"한종",c:"Q반",p:[]},{n:"류주희",c:"Q반",p:[]},{n:"강효상",c:"Q반",p:["s1"]},
  {n:"이용재",c:"R반",p:[]},{n:"최원재",c:"R반",p:[]},{n:"연대광",c:"R반",p:[]},{n:"류재일",c:"R반",p:[]},{n:"서석량",c:"R반",p:[]},{n:"윤연철",c:"R반",p:[]},{n:"이승현",c:"R반",p:[]},{n:"김병찬",c:"R반",p:[]},{n:"김충호",c:"R반",p:[]},
  {n:"권혁만",c:"S반",p:["s2"]},{n:"김태형",c:"S반",p:["s1","s2"]},{n:"권수연",c:"S반",p:["s2"]},{n:"김태로",c:"S반",p:["s2","s3"]},{n:"현진",c:"S반",p:["s2"]},{n:"안세은",c:"S반",p:["s2","s3"]},{n:"이종문",c:"S반",p:["s1","s2"]},
  {n:"임은주",c:"U반",p:[]},{n:"김민지",c:"U반",p:[]},{n:"최나혹",c:"U반",p:[]},{n:"김도연",c:"U반",p:[]},{n:"황현",c:"U반",p:["s1"]},{n:"김미진",c:"U반",p:["s2","s3"]},{n:"윤민속",c:"U반",p:[]},{n:"강용구",c:"U반",p:[]},
  {n:"정용국",c:"V반",p:[]},{n:"최준우",c:"V반",p:[]},{n:"김선재",c:"V반",p:[]},{n:"윤다희",c:"V반",p:[]},{n:"송원길",c:"V반",p:[]},{n:"정윤환",c:"V반",p:[]},{n:"김재완",c:"V반",p:[]},{n:"고연진",c:"V반",p:[]},{n:"이다연",c:"V반",p:[]},{n:"이지홍",c:"V반",p:[]},
  {n:"고자경",c:"개인과외",p:[]},{n:"고금영",c:"개인과외",p:[]},{n:"주혜림",c:"개인과외",p:[]},{n:"이상민",c:"개인과외",p:[]},{n:"양수지",c:"개인과외",p:[]},{n:"곽은정",c:"개인과외",p:[]},{n:"유현준",c:"개인과외",p:[]},{n:"윤서희",c:"개인과외",p:[]},{n:"김성준",c:"개인과외",p:[]},
];

// UI 원자
const PBar = ({value,color=C.blue,h=8,label}) => (<div>{label&&<div style={{display:"flex",justifyContent:"space-between",marginBottom:4,fontSize:12,color:C.textMid}}><span>{label}</span><span style={{fontWeight:700,color}}>{value}%</span></div>}<div style={{background:C.border,borderRadius:99,height:h,overflow:"hidden"}}><div style={{width:`${value}%`,height:"100%",background:color,borderRadius:99,transition:"width .4s"}}/></div></div>);
const Donut = ({value,total,color=C.blue,size=120,label}) => { const p=pct(value,total); return (<div style={{textAlign:"center"}}><div style={{position:"relative",width:size,height:size,margin:"0 auto"}}><PieChart width={size} height={size}><Pie data={[{v:p},{v:100-p}]} dataKey="v" innerRadius={size*.35} outerRadius={size*.47} startAngle={90} endAngle={-270} strokeWidth={0}><Cell fill={color}/><Cell fill={C.border}/></Pie></PieChart><div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center"}}><span style={{fontSize:size*.19,fontWeight:800,color}}>{p}%</span><span style={{fontSize:size*.1,color:C.textLight}}>완료</span></div></div>{label&&<div style={{marginTop:6,fontSize:12,fontWeight:600,color:C.textMid}}>{label}</div>}</div>); };
const SecT = ({children}) => <div style={{fontSize:15,fontWeight:800,color:C.navy,marginBottom:16,display:"flex",alignItems:"center",gap:8}}>{children}<div style={{flex:1,height:1,background:C.border,marginLeft:8}}/></div>;
const Bdg  = ({children,color=C.blue,bg}) => <span style={{background:bg||color+"18",color,borderRadius:6,padding:"2px 7px",fontSize:10,fontWeight:700}}>{children}</span>;
const Tog  = ({value,onChange,label}) => (<label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer"}}><div onClick={()=>onChange(!value)} style={{width:40,height:22,borderRadius:11,background:value?C.blue:C.border,position:"relative",transition:"background .2s",cursor:"pointer",flexShrink:0}}><div style={{position:"absolute",top:3,left:value?20:3,width:16,height:16,borderRadius:"50%",background:"#fff",transition:"left .2s"}}/></div><span style={{fontSize:13,color:value?C.blue:C.textMid,fontWeight:value?700:400}}>{label}</span></label>);
const GSel = ({value,onChange,label}) => (<div style={{display:"flex",flexDirection:"column",gap:4}}><label style={{fontSize:11,fontWeight:600,color:C.textMid}}>{label}</label><select value={value} onChange={e=>onChange(e.target.value)} style={{padding:"7px 10px",borderRadius:8,border:`1.5px solid ${value?gCol(value):C.border}`,fontSize:14,fontWeight:700,color:value?gCol(value):C.textLight,background:value?gCol(value)+"12":C.card,cursor:"pointer",outline:"none"}}><option value="">등급</option>{["A","B","C","D","F"].map(g=><option key={g} value={g}>{g}</option>)}</select></div>);
const Overlay = ({onClose,children,maxW=490}) => (<div style={{position:"fixed",inset:0,background:"#00000088",zIndex:999,display:"flex",alignItems:"center",justifyContent:"center",padding:16}}><div style={{background:C.card,borderRadius:20,width:"100%",maxWidth:maxW,maxHeight:"90vh",overflow:"auto",boxShadow:"0 24px 80px #0008"}}>{children}</div></div>);
const OHead = ({title,onClose}) => (<div style={{background:C.navy,borderRadius:"20px 20px 0 0",padding:"16px 24px",display:"flex",alignItems:"center",justifyContent:"space-between"}}><div style={{fontSize:15,fontWeight:900,color:"#fff"}}>{title}</div><button onClick={onClose} style={{background:"#ffffff22",border:"none",borderRadius:7,color:"#fff",padding:"4px 12px",cursor:"pointer",fontWeight:700}}>닫기</button></div>);

function CountDown() {
  const [rem,setRem]=useState({d:0,h:0,m:0,s:0,past:false,total:0});
  useEffect(()=>{
    const exam=new Date("2026-09-12T09:00:00");
    const calc=()=>{
      const diff=exam-new Date();
      if(diff<=0){setRem({d:0,h:0,m:0,s:0,past:true,total:0});return;}
      setRem({d:Math.floor(diff/86400000),h:Math.floor((diff%86400000)/3600000),m:Math.floor((diff%3600000)/60000),s:Math.floor((diff%60000)/1000),past:false,total:diff});
    };
    calc(); const t=setInterval(calc,1000); return()=>clearInterval(t);
  },[]);
  const totalDays=Math.ceil((new Date("2026-09-12T09:00:00")-new Date("2026-04-01"))/86400000);
  const remDays=rem.d+(rem.past?0:1);
  const prog=Math.max(0,Math.min(100,Math.round((1-remDays/totalDays)*100)));
  return (
    <div style={{background:`linear-gradient(135deg,${C.navy},#071525)`,borderRadius:18,padding:"22px 28px",marginBottom:20,overflow:"hidden",position:"relative"}}>
      <div style={{position:"absolute",inset:0,background:`linear-gradient(90deg,${C.blue}22 ${prog}%,transparent ${prog}%)`,pointerEvents:"none"}}/>
      {rem.past?(
        <div style={{textAlign:"center",padding:"16px 0"}}>
          <div style={{fontSize:32,fontWeight:900,color:C.accent}}>🎉 시험 완료!</div>
          <div style={{fontSize:14,color:"#8ab0d0",marginTop:4}}>2026 건축사 자격시험</div>
        </div>
      ):(
        <div style={{display:"flex",alignItems:"center",gap:24,flexWrap:"wrap"}}>
          <div>
            <div style={{fontSize:10,color:"#6880a0",letterSpacing:3,fontWeight:700,marginBottom:6}}>2026 건축사 자격시험</div>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
              <div style={{background:"#ffffff12",borderRadius:10,padding:"4px 14px",textAlign:"center"}}>
                <div style={{fontSize:42,fontWeight:900,color:C.accent,lineHeight:1.1}}>D-{rem.d}</div>
                <div style={{fontSize:9,color:"#8ab0d0",letterSpacing:1,marginTop:2}}>일</div>
              </div>
              <div style={{fontSize:22,color:"#344060",fontWeight:300}}>|</div>
              <div style={{display:"flex",gap:6}}>
                {[[rem.h,"시간"],[rem.m,"분"],[rem.s,"초"]].map(([v,lbl])=>(
                  <div key={lbl} style={{background:"#ffffff10",borderRadius:8,padding:"6px 10px",textAlign:"center",minWidth:44}}>
                    <div style={{fontSize:20,fontWeight:800,color:"#b0c8e8",lineHeight:1}}>{String(v).padStart(2,"0")}</div>
                    <div style={{fontSize:8,color:"#6880a0",marginTop:2}}>{lbl}</div>
                  </div>
                ))}
              </div>
            </div>
            <div style={{height:4,background:"#ffffff12",borderRadius:99,overflow:"hidden",width:260}}>
              <div style={{width:`${prog}%`,height:"100%",background:`linear-gradient(90deg,${C.blue},${C.accent})`,borderRadius:99,transition:"width 1s"}}/>
            </div>
            <div style={{fontSize:10,color:"#6880a0",marginTop:4}}>학습 진행률 {prog}% (4.1 ~ 9.12)</div>
          </div>
          <div style={{flex:1,textAlign:"right"}}>
            <div style={{fontSize:11,color:"#6880a0",marginBottom:4}}>시험일</div>
            <div style={{fontSize:18,fontWeight:800,color:"#fff"}}>2026년 9월 12일 토요일</div>
            <div style={{fontSize:12,color:"#6880a0",marginTop:2}}>오전 9:00 시작</div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// 반별 출석 체크 뷰
// ─────────────────────────────────────────────────────────
function ClassAttendView({students, classSchedules, onAttendChange}) {
  const [selCls, setSelCls] = useState("");
  const [selWeekIdx, setSelWeekIdx] = useState(0);

  const classNames = [...new Set(students.map(s=>s.info.className))].sort((a,b)=>a.localeCompare(b,"ko"));
  const clsStudents = students.filter(s=>s.info.className===selCls);
  const sched = classSchedules[selCls];
  const classDates = sched ? genClassDates(sched) : [];
  // 주차 목록 (EXAM_DATE 제외)
  const weeks = classDates.filter(d=>d!==EXAM_DATE);

  const selDate = weeks[selWeekIdx] || "";
  const sCol = s => s==="출석"?C.success:s==="결석"?C.danger:s==="지각"?C.warn:s==="조퇴"?"#7C3AED":s==="보강"?C.blue:C.border;
  const nextS = s => s==="출석"?"결석":s==="결석"?"지각":s==="지각"?"조퇴":s==="조퇴"?"보강":s==="보강"?"":"출석";

  const toggle = (studentId, date) => {
    const s = students.find(x=>x.id===studentId);
    if(!s) return;
    const cur = s.attend?.[date]||"";
    const next = nextS(cur);
    const newAttend = {...s.attend};
    if(next==="") delete newAttend[date]; else newAttend[date]=next;
    onAttendChange(studentId, newAttend);
  };

  const bulkSet = (status) => {
    clsStudents.forEach(s => {
      const newAttend = {...s.attend};
      if(status==="") delete newAttend[selDate]; else newAttend[selDate]=status;
      onAttendChange(s.id, newAttend);
    });
  };

  return (
    <div>
      {/* 반 선택 */}
      <div style={{marginBottom:14}}>
        <div style={{fontSize:12,fontWeight:700,color:C.textMid,marginBottom:6}}>반 선택</div>
        <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
          {classNames.map(cls=>(
            <button key={cls} onClick={()=>{setSelCls(cls);setSelWeekIdx(0);}}
              style={{padding:"6px 12px",borderRadius:8,border:`1.5px solid ${selCls===cls?C.blue:C.border}`,background:selCls===cls?C.blue:C.card,color:selCls===cls?"#fff":C.textMid,fontWeight:selCls===cls?700:400,cursor:"pointer",fontSize:12}}>
              {cls}<span style={{fontSize:10,opacity:.7,marginLeft:4}}>{students.filter(s=>s.info.className===cls).length}명</span>
            </button>
          ))}
        </div>
      </div>

      {selCls&&!sched&&<div style={{background:"#FEF9EC",borderRadius:10,padding:"12px 16px",fontSize:12,color:C.warn,fontWeight:700}}>⚠️ {selCls} 수업 일정이 없어요. ⚙️ 설정 → 📅 수업 일정에서 먼저 설정해주세요.</div>}

      {selCls&&sched&&weeks.length===0&&<div style={{textAlign:"center",padding:"24px 0",color:C.textLight,fontSize:13}}>생성된 수업일이 없어요</div>}

      {selCls&&sched&&weeks.length>0&&(
        <div>
          {/* 주차 선택 */}
          <div style={{marginBottom:14}}>
            <div style={{fontSize:12,fontWeight:700,color:C.textMid,marginBottom:6}}>주차 선택</div>
            <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
              {weeks.map((date,idx)=>(
                <button key={date} onClick={()=>setSelWeekIdx(idx)}
                  style={{padding:"5px 10px",borderRadius:7,border:`1.5px solid ${selWeekIdx===idx?C.accent:C.border}`,background:selWeekIdx===idx?C.accent:C.card,color:selWeekIdx===idx?C.navy:C.textMid,fontWeight:selWeekIdx===idx?800:400,cursor:"pointer",fontSize:11}}>
                  {idx+1}주차<span style={{fontSize:9,display:"block",opacity:.7}}>{date}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 선택된 주차 정보 */}
          <div style={{background:C.navyMid,borderRadius:10,padding:"10px 16px",marginBottom:12,display:"flex",alignItems:"center",gap:16,flexWrap:"wrap"}}>
            <div>
              <div style={{fontSize:11,color:"#8ab0d0"}}>선택된 수업일</div>
              <div style={{fontSize:16,fontWeight:800,color:C.accent}}>{selWeekIdx+1}주차 — {selDate} ({dayKr(selDate)})</div>
            </div>
            <div style={{flex:1}}/>
            <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
              {[["전체 출석","출석",C.success],["전체 결석","결석",C.danger],["전체 지각","지각",C.warn],["전체 조퇴","조퇴","#7C3AED"],["전체 보강","보강",C.blue],["초기화","",C.textLight]].map(([lbl,st,col])=>(
                <button key={lbl} onClick={()=>bulkSet(st)} style={{padding:"5px 11px",borderRadius:7,border:`1px solid ${col}55`,background:col+"18",color:col,cursor:"pointer",fontSize:11,fontWeight:700}}>{lbl}</button>
              ))}
            </div>
          </div>

          {/* 학생 출석 리스트 */}
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:8}}>
            {clsStudents.map(s=>{
              const status = s.attend?.[selDate]||"";
              const sc = sCol(status);
              return (
                <button key={s.id} onClick={()=>toggle(s.id, selDate)}
                  style={{display:"flex",alignItems:"center",gap:10,padding:"12px 16px",borderRadius:11,border:`2px solid ${status?sc:C.border}`,background:status?sc+"14":C.card,cursor:"pointer",transition:"all .15s",textAlign:"left"}}>
                  <div style={{width:32,height:32,borderRadius:8,background:status?sc+"22":C.bg,display:"flex",alignItems:"center",justifyContent:"center",fontSize:14,flexShrink:0}}>👤</div>
                  <div style={{flex:1}}>
                    <div style={{fontSize:13,fontWeight:700,color:C.text}}>{s.info.name}</div>
                    <div style={{fontSize:11,color:status?sc:C.textLight,fontWeight:status?700:400}}>{status||"미체크"}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* 이번 주차 통계 */}
          {selDate&&(()=>{
            const vals=clsStudents.map(s=>s.attend?.[selDate]||"");
            const out=vals.filter(s=>s==="출석").length, absent=vals.filter(s=>s==="결석").length, late=vals.filter(s=>s==="지각").length, nocheck=vals.filter(s=>s==="").length;
            return(
              <div style={{display:"flex",gap:8,marginTop:14,flexWrap:"wrap"}}>
                {[["출석",out,C.success],["결석",absent,C.danger],["지각",late,C.warn],["미체크",nocheck,C.textLight]].map(([l,n,col])=>(
                  <div key={l} style={{background:col+"12",borderRadius:8,padding:"6px 14px",border:`1px solid ${col}44`}}><span style={{fontSize:11,color:col,fontWeight:700}}>{l} {n}명</span></div>
                ))}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────
// 숙제 문제 유형별 뷰 (전 과목 한번에)
// ─────────────────────────────────────────────────────────
function HwTypeView({student, hwTypes, onToggle}) {
  const [selType, setSelType] = useState(hwTypes[0]?.id||"");
  const activeSubIds = allSubIds().filter(sid=>!isPassed(sid,student.info));
  const type = hwTypes.find(t=>t.id===selType);
  const isG = selType==="기출";

  if(!type) return null;

  return (
    <div>
      {/* 문제 유형 탭 */}
      <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:16}}>
        {hwTypes.map(t=>{
          const totalDone = activeSubIds.reduce((acc,sid)=>{
            let n=0; for(let i=0;i<t.count;i++) if(student.subjects[sid]?.hw?.[t.id]?.[i]) n++;
            return acc+n;
          },0);
          const totalMax = t.count * activeSubIds.length;
          const p = pct(totalDone, totalMax);
          return(
            <button key={t.id} onClick={()=>setSelType(t.id)}
              style={{padding:"8px 14px",borderRadius:10,border:`1.5px solid ${selType===t.id?C.blue:C.border}`,background:selType===t.id?C.blue:C.card,color:selType===t.id?"#fff":C.textMid,fontWeight:selType===t.id?800:400,cursor:"pointer",fontSize:12,textAlign:"left"}}>
              <div>{t.name}</div>
              <div style={{fontSize:10,opacity:.8,marginTop:2}}>{totalDone}/{totalMax} ({p}%)</div>
            </button>
          );
        })}
      </div>

      {/* 선택된 유형의 전 과목 문제 */}
      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        {activeSubIds.map(sid=>{
          const done = Array.from({length:type.count},(_,i)=>student.subjects[sid]?.hw?.[type.id]?.[i]).filter(Boolean).length;
          return(
            <div key={sid} style={{background:C.card,borderRadius:12,border:`1px solid ${C.border}`,overflow:"hidden"}}>
              <div style={{background:C.navyMid,padding:"10px 16px",display:"flex",alignItems:"center",justifyContent:"space-between"}}>
                <span style={{fontWeight:800,color:"#fff",fontSize:14}}>{subName(sid)}</span>
                <div style={{display:"flex",alignItems:"center",gap:10}}>
                  <span style={{fontSize:12,color:C.accentSoft}}>{done}/{type.count}</span>
                  {onToggle&&<div style={{display:"flex",gap:4}}>
                    <button onClick={()=>{for(let i=0;i<type.count;i++)if(!student.subjects[sid]?.hw?.[type.id]?.[i])onToggle(sid,type.id,i);}} style={{padding:"3px 9px",background:C.success+"22",border:`1px solid ${C.success}44`,borderRadius:6,cursor:"pointer",fontSize:10,color:C.success,fontWeight:700}}>전체✓</button>
                    <button onClick={()=>{for(let i=0;i<type.count;i++)if(student.subjects[sid]?.hw?.[type.id]?.[i])onToggle(sid,type.id,i);}} style={{padding:"3px 9px",background:"#f5f5f5",border:`1px solid ${C.border}`,borderRadius:6,cursor:"pointer",fontSize:10,color:C.textLight,fontWeight:700}}>해제</button>
                  </div>}
                </div>
              </div>
              <div style={{padding:"12px 14px",display:"grid",gridTemplateColumns:isG?"repeat(auto-fill,minmax(110px,1fr))":"repeat(auto-fill,minmax(72px,1fr))",gap:5}}>
                {Array.from({length:type.count},(_,i)=>{
                  const checked=!!student.subjects[sid]?.hw?.[type.id]?.[i];
                  const label=isG?(GICHUL[i]||`${i+1}번`):`${i+1}번`;
                  return(
                    <button key={i} onClick={()=>onToggle&&onToggle(sid,type.id,i)}
                      style={{padding:"8px 6px",borderRadius:8,border:`2px solid ${checked?C.blue:C.border}`,background:checked?C.blue:C.bg,cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:2,transition:"all .15s"}}>
                      <span style={{fontSize:13}}>{checked?"✓":"○"}</span>
                      <span style={{fontSize:9,fontWeight:700,color:checked?"#fff":C.textMid,whiteSpace:"nowrap",textAlign:"center",lineHeight:1.3}}>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AttendList({classDates=[],attend={},onAttendChange,readOnly}) {
  const sCol=s=>s==="출석"?C.success:s==="결석"?C.danger:s==="지각"?C.warn:s==="조퇴"?"#7C3AED":s==="보강"?C.blue:C.border;
  const nextS=s=>s==="출석"?"결석":s==="결석"?"지각":s==="지각"?"조퇴":s==="조퇴"?"보강":s==="보강"?"":"출석";
  const toggle=(ds)=>{ if(readOnly)return; const cur=attend[ds]||"",next=nextS(cur); const u={...attend}; if(next==="")delete u[ds]; else u[ds]=next; onAttendChange(u); };
  const bulkSet=(status)=>{ if(readOnly)return; const u={...attend}; classDates.filter(d=>d!==EXAM_DATE).forEach(d=>{if(status==="")delete u[d];else u[d]=status;}); onAttendChange(u); };
  const real=classDates.filter(d=>d!==EXAM_DATE);
  const out=real.filter(d=>attend[d]==="출석").length,absent=real.filter(d=>attend[d]==="결석").length,late=real.filter(d=>attend[d]==="지각").length,early=real.filter(d=>attend[d]==="조퇴").length,makeup=real.filter(d=>attend[d]==="보강").length,total=out+absent+late+early+makeup;
  return (
    <div>
      <div style={{display:"flex",gap:8,marginBottom:10,flexWrap:"wrap"}}>
        {[["출석",out,C.success],["결석",absent,C.danger],["지각",late,C.warn]].map(([l,n,col])=>(<div key={l} style={{background:col+"12",borderRadius:8,padding:"6px 14px",border:`1px solid ${col}44`}}><span style={{fontSize:11,color:col,fontWeight:700}}>{l} {n}회</span></div>))}
        <div style={{background:C.bg,borderRadius:8,padding:"6px 14px",border:`1px solid ${C.border}`}}><span style={{fontSize:11,color:C.blue,fontWeight:700}}>출석률 {total>0?pct(out+early+makeup,total):0}%</span></div>
      </div>
      {!readOnly&&real.length>0&&(<div style={{display:"flex",gap:5,marginBottom:12,flexWrap:"wrap",alignItems:"center"}}><span style={{fontSize:11,color:C.textLight}}>일괄:</span>{[["전체 출석","출석",C.success],["전체 결석","결석",C.danger],["전체 지각","지각",C.warn],["초기화","",C.textLight]].map(([lbl,st,col])=>(<button key={lbl} onClick={()=>bulkSet(st)} style={{padding:"4px 10px",borderRadius:7,border:`1px solid ${col}55`,background:col+"12",color:col,cursor:"pointer",fontSize:11,fontWeight:700}}>{lbl}</button>))}</div>)}
      {classDates.length===0?<div style={{textAlign:"center",padding:"24px 0",color:C.textLight,fontSize:13}}>⚙️ 설정 → 📅 수업 일정에서 수업 요일/날짜를 설정해주세요</div>:
      <div style={{display:"flex",flexDirection:"column",gap:4,maxHeight:400,overflowY:"auto"}}>
        {classDates.map((ds,idx)=>{ const isExam=ds===EXAM_DATE,status=attend[ds]||"",sc=sCol(status);
          return (<div key={ds} style={{display:"flex",alignItems:"center",gap:10,background:isExam?"#FEF2F2":C.card,borderRadius:9,padding:"8px 14px",border:`1.5px solid ${isExam?C.danger:status?sc+"66":C.border}`}}>
            <div style={{width:38,textAlign:"center",flexShrink:0,fontSize:10,color:C.textLight}}>{isExam?"시험":idx+1+"주차"}</div>
            <div style={{flex:1}}><span style={{fontSize:14,fontWeight:700,color:isExam?C.danger:C.navy}}>{ds}</span><span style={{fontSize:12,color:C.textLight,marginLeft:8}}>({dayKr(ds)})</span>{isExam&&<span style={{fontSize:11,color:C.danger,fontWeight:800,marginLeft:8}}>🏛 건축사 시험일</span>}</div>
            {!isExam&&<button onClick={()=>toggle(ds)} style={{padding:"5px 14px",borderRadius:8,border:`1.5px solid ${status?sc:C.border}`,background:status?sc+"18":C.bg,color:status?sc:C.textLight,fontWeight:700,cursor:readOnly?"default":"pointer",fontSize:12,minWidth:56}}>{status||"미체크"}</button>}
          </div>);
        })}
      </div>}
      {!readOnly&&classDates.length>0&&<div style={{fontSize:11,color:C.textLight,marginTop:6,textAlign:"right"}}>클릭 → 출석→결석→지각→조퇴→보강→초기화</div>}
    </div>
  );
}

function MakeupSection({makeups=[],onChange,allClasses=[],classDates=[],readOnly}) {
  const [editing,setEditing]=useState(null);
  const [form,setForm]=useState({});
  const upd=(k,v)=>setForm(f=>({...f,[k]:v}));
  const typeColor=t=>t==="청강"?C.blue:t==="결석보강"?C.danger:t==="지각보강"?C.warn:C.textMid;
  const typeLabel=t=>t==="청강"?"🎧 청강":t==="결석보강"?"📚 결석보강":t==="지각보강"?"⏰ 지각보강":"📝 기타";
  const openNew=()=>{setForm({id:uid(),missedDate:"",type:"청강",makeupDate:"",makeupClass:"",note:""});setEditing("new");};
  const save=()=>{ if(editing==="new")onChange([...makeups,form]); else onChange(makeups.map(r=>r.id===editing?form:r)); setEditing(null);setForm({}); };
  return (
    <div>
      {!readOnly&&<button onClick={openNew} style={{background:C.blue,color:"#fff",border:"none",borderRadius:9,padding:"9px 18px",fontWeight:700,cursor:"pointer",fontSize:13,marginBottom:14}}>+ 청강/보강 기록 추가</button>}
      {makeups.length===0&&<div style={{textAlign:"center",padding:"20px 0",color:C.textLight,fontSize:13}}>청강/보강 기록이 없어요</div>}
      <div style={{display:"flex",flexDirection:"column",gap:8}}>
        {[...makeups].sort((a,b)=>a.missedDate.localeCompare(b.missedDate)).map(r=>(
          <div key={r.id} style={{background:C.bg,borderRadius:12,padding:"12px 16px",border:`1px solid ${C.border}`}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8,flexWrap:"wrap"}}>
              <span style={{background:typeColor(r.type)+"18",color:typeColor(r.type),borderRadius:7,padding:"3px 10px",fontSize:12,fontWeight:800}}>{typeLabel(r.type)}</span>
              {!readOnly&&<div style={{marginLeft:"auto",display:"flex",gap:6}}>
                <button onClick={()=>{setForm({...r});setEditing(r.id);}} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:7,padding:"3px 10px",cursor:"pointer",fontSize:11,color:C.textMid}}>✏️</button>
                <button onClick={()=>onChange(makeups.filter(x=>x.id!==r.id))} style={{background:"none",border:`1px solid ${C.danger}44`,borderRadius:7,padding:"3px 10px",cursor:"pointer",fontSize:11,color:C.danger}}>삭제</button>
              </div>}
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
              {r.missedDate&&<div style={{background:"#FEF2F2",borderRadius:8,padding:"6px 12px"}}><div style={{fontSize:9,color:C.danger,fontWeight:700}}>원래 수업일</div><div style={{fontSize:12,color:C.text,fontWeight:600}}>{r.missedDate} ({dayKr(r.missedDate)})</div></div>}
              {r.makeupDate&&<div style={{background:"#ECFDF5",borderRadius:8,padding:"6px 12px"}}><div style={{fontSize:9,color:C.success,fontWeight:700}}>{r.type==="청강"?"청강일":"보강일"}</div><div style={{fontSize:12,color:C.text,fontWeight:600}}>{r.makeupDate} ({dayKr(r.makeupDate)})</div></div>}
              {r.makeupClass&&<div style={{background:"#EBF0FB",borderRadius:8,padding:"6px 12px"}}><div style={{fontSize:9,color:C.blue,fontWeight:700}}>대상 반</div><div style={{fontSize:12,color:C.text,fontWeight:600}}>{r.makeupClass}</div></div>}
            </div>
            {r.note&&<div style={{marginTop:8,fontSize:12,color:C.textMid,background:"#fff",borderRadius:7,padding:"6px 10px",border:`1px solid ${C.border}`}}>{r.note}</div>}
          </div>
        ))}
      </div>
      {editing&&(<Overlay onClose={()=>{setEditing(null);setForm({});}}>
        <OHead title={editing==="new"?"청강/보강 추가":"기록 수정"} onClose={()=>{setEditing(null);setForm({});}}/>
        <div style={{padding:24,display:"flex",flexDirection:"column",gap:14}}>
          <div><label style={{fontSize:12,fontWeight:700,color:C.textMid,display:"block",marginBottom:8}}>유형</label><div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{[["청강","🎧 청강"],["결석보강","📚 결석보강"],["지각보강","⏰ 지각보강"],["기타","📝 기타"]].map(([v,l])=>(<button key={v} onClick={()=>upd("type",v)} style={{padding:"7px 12px",borderRadius:9,border:`1.5px solid ${form.type===v?typeColor(v):C.border}`,background:form.type===v?typeColor(v)+"18":C.card,color:form.type===v?typeColor(v):C.textMid,fontWeight:form.type===v?700:400,cursor:"pointer",fontSize:12}}>{l}</button>))}</div></div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <div><label style={{fontSize:12,fontWeight:700,color:C.danger,display:"block",marginBottom:5}}>원래 수업일</label><select value={form.missedDate||""} onChange={e=>upd("missedDate",e.target.value)} style={{width:"100%",padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none"}}><option value="">선택</option>{classDates.filter(d=>d!==EXAM_DATE).map(d=><option key={d} value={d}>{d} ({dayKr(d)})</option>)}</select></div>
            <div><label style={{fontSize:12,fontWeight:700,color:C.success,display:"block",marginBottom:5}}>{form.type==="청강"?"청강일":"보강일"}</label><input type="date" value={form.makeupDate||""} onChange={e=>upd("makeupDate",e.target.value)} min="2026-04-01" max="2026-09-12" style={{width:"100%",padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",boxSizing:"border-box"}}/></div>
          </div>
          <div><label style={{fontSize:12,fontWeight:700,color:C.blue,display:"block",marginBottom:5}}>대상 반</label><select value={form.makeupClass||""} onChange={e=>upd("makeupClass",e.target.value)} style={{width:"100%",padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none"}}><option value="">선택 (선택사항)</option>{allClasses.map(c=><option key={c} value={c}>{c}</option>)}</select></div>
          <div><label style={{fontSize:12,fontWeight:700,color:C.textMid,display:"block",marginBottom:5}}>메모</label><textarea value={form.note||""} onChange={e=>upd("note",e.target.value)} placeholder="특이사항..." rows={3} style={{width:"100%",padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",resize:"vertical",fontFamily:"inherit",boxSizing:"border-box"}}/></div>
          <div style={{display:"flex",gap:10}}><button onClick={save} style={{flex:1,background:C.navy,color:"#fff",border:"none",borderRadius:11,padding:13,fontWeight:800,cursor:"pointer",fontSize:14}}>저장</button><button onClick={()=>{setEditing(null);setForm({});}} style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:11,padding:"13px 18px",cursor:"pointer",color:C.textMid,fontSize:13}}>취소</button></div>
        </div>
      </Overlay>)}
    </div>
  );
}

function CounselingSection({counseling=[],onChange,readOnly}) {
  const [editing,setEditing]=useState(null);
  const [form,setForm]=useState({});
  const upd=(k,v)=>setForm(f=>({...f,[k]:v}));
  const toggleSubj=(key,sub)=>{const cur=form[key]||[];upd(key,cur.includes(sub)?cur.filter(s=>s!==sub):[...cur,sub]);};
  const openNew=()=>{setForm({id:uid(),date:new Date().toISOString().slice(0,10),session:"1차",hardest:[],easiest:[],dailyHours:"",weeklyHours:"",goal:"",notes:""});setEditing("new");};
  const save=()=>{if(editing==="new")onChange([...counseling,form]);else onChange(counseling.map(r=>r.id===editing?form:r));setEditing(null);setForm({});};
  return (
    <div>
      {!readOnly&&<button onClick={openNew} style={{background:C.blue,color:"#fff",border:"none",borderRadius:9,padding:"9px 18px",fontWeight:700,cursor:"pointer",fontSize:13,marginBottom:14}}>+ 상담 기록 추가</button>}
      {counseling.length===0&&<div style={{textAlign:"center",padding:"24px 0",color:C.textLight,fontSize:13}}>상담 기록이 없어요</div>}
      <div style={{display:"flex",flexDirection:"column",gap:10}}>
        {[...counseling].sort((a,b)=>b.date.localeCompare(a.date)).map(r=>{
          const hl=toArr(r.hardest),el=toArr(r.easiest);
          return (<div key={r.id} style={{background:C.bg,borderRadius:12,padding:14,border:`1px solid ${C.border}`}}>
            <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8,flexWrap:"wrap"}}>
              <span style={{background:C.navy,color:C.accent,borderRadius:6,padding:"2px 10px",fontSize:12,fontWeight:800}}>{r.session}</span>
              <span style={{fontSize:13,fontWeight:700,color:C.navy}}>{r.date}</span>
              {!readOnly&&<div style={{marginLeft:"auto",display:"flex",gap:6}}>
                <button onClick={()=>{setForm({...r,hardest:toArr(r.hardest),easiest:toArr(r.easiest)});setEditing(r.id);}} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:7,padding:"3px 10px",cursor:"pointer",fontSize:11,color:C.textMid}}>✏️</button>
                <button onClick={()=>onChange(counseling.filter(x=>x.id!==r.id))} style={{background:"none",border:`1px solid ${C.danger}44`,borderRadius:7,padding:"3px 10px",cursor:"pointer",fontSize:11,color:C.danger}}>삭제</button>
              </div>}
            </div>
            <div style={{display:"flex",flexWrap:"wrap",gap:8,marginBottom:r.notes?8:0}}>
              {hl.length>0&&<div style={{background:"#FEF2F2",borderRadius:8,padding:"6px 10px"}}><div style={{fontSize:9,color:C.danger,fontWeight:700}}>😓 어려운 과목</div><div style={{fontSize:11,color:C.text,fontWeight:600}}>{hl.join(", ")}</div></div>}
              {el.length>0&&<div style={{background:"#ECFDF5",borderRadius:8,padding:"6px 10px"}}><div style={{fontSize:9,color:C.success,fontWeight:700}}>😊 쉬운 과목</div><div style={{fontSize:11,color:C.text,fontWeight:600}}>{el.join(", ")}</div></div>}
              {r.dailyHours&&<div style={{background:C.bg,borderRadius:8,padding:"6px 10px",border:`1px solid ${C.border}`}}><div style={{fontSize:9,color:C.textLight,fontWeight:700}}>⏰ 일</div><div style={{fontSize:11,color:C.text,fontWeight:600}}>{r.dailyHours}h</div></div>}
              {r.weeklyHours&&<div style={{background:C.bg,borderRadius:8,padding:"6px 10px",border:`1px solid ${C.border}`}}><div style={{fontSize:9,color:C.textLight,fontWeight:700}}>📅 주</div><div style={{fontSize:11,color:C.text,fontWeight:600}}>{r.weeklyHours}h</div></div>}
              {r.goal&&<div style={{background:"#EBF0FB",borderRadius:8,padding:"6px 10px"}}><div style={{fontSize:9,color:C.blue,fontWeight:700}}>🎯</div><div style={{fontSize:11,color:C.text,fontWeight:600}}>{r.goal}</div></div>}
            </div>
            {r.notes&&<div style={{background:"#fff",borderRadius:8,padding:"8px 12px",border:`1px solid ${C.border}`,fontSize:13,color:C.text,lineHeight:1.7,whiteSpace:"pre-wrap"}}>{r.notes}</div>}
          </div>);
        })}
      </div>
      {editing&&(<Overlay onClose={()=>{setEditing(null);setForm({});}}>
        <OHead title={editing==="new"?"새 상담 기록":"상담 수정"} onClose={()=>{setEditing(null);setForm({});}}/>
        <div style={{padding:24,display:"flex",flexDirection:"column",gap:14}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            <div><label style={{fontSize:12,fontWeight:700,color:C.textMid,display:"block",marginBottom:5}}>차수</label><select value={form.session||"1차"} onChange={e=>upd("session",e.target.value)} style={{width:"100%",padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none"}}>{["1차","2차","3차","4차","5차","6차","7차","8차","9차","10차"].map(s=><option key={s}>{s}</option>)}</select></div>
            <div><label style={{fontSize:12,fontWeight:700,color:C.textMid,display:"block",marginBottom:5}}>날짜</label><input type="date" value={form.date||""} onChange={e=>upd("date",e.target.value)} style={{width:"100%",padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",boxSizing:"border-box"}}/></div>
          </div>
          {[["😓 어려운 과목 (복수선택)","hardest",C.danger],["😊 쉬운 과목 (복수선택)","easiest",C.success]].map(([lbl,key,col])=>(
            <div key={key}><label style={{fontSize:12,fontWeight:700,color:col,display:"block",marginBottom:8}}>{lbl}</label>
              <div style={{display:"flex",flexWrap:"wrap",gap:5}}>{SUBJECTS_ALL.map(sub=>{const on=(form[key]||[]).includes(sub);return(<button key={sub} onClick={()=>toggleSubj(key,sub)} style={{padding:"5px 10px",borderRadius:8,border:`1.5px solid ${on?col:C.border}`,background:on?col+"18":C.card,color:on?col:C.textMid,fontWeight:on?700:400,cursor:"pointer",fontSize:11}}>{on&&"✓ "}{sub}</button>);})}</div>
            </div>
          ))}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
            {[["⏰ 일 공부(h)","dailyHours"],["📅 주 공부(h)","weeklyHours"]].map(([lbl,key])=>(<div key={key}><label style={{fontSize:12,fontWeight:700,color:C.textMid,display:"block",marginBottom:5}}>{lbl}</label><input type="number" min="0" max="24" value={form[key]||""} onChange={e=>upd(key,e.target.value)} style={{width:"100%",padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",boxSizing:"border-box"}}/></div>))}
          </div>
          <div><label style={{fontSize:12,fontWeight:700,color:C.blue,display:"block",marginBottom:5}}>🎯 목표</label><input value={form.goal||""} onChange={e=>upd("goal",e.target.value)} placeholder="예: 2026년 합격" style={{width:"100%",padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",boxSizing:"border-box"}}/></div>
          <div><label style={{fontSize:12,fontWeight:700,color:C.textMid,display:"block",marginBottom:5}}>📝 메모</label><textarea value={form.notes||""} onChange={e=>upd("notes",e.target.value)} placeholder="상담 내용..." rows={4} style={{width:"100%",padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",resize:"vertical",fontFamily:"inherit",boxSizing:"border-box"}}/></div>
          <div style={{display:"flex",gap:10}}><button onClick={save} style={{flex:1,background:C.navy,color:"#fff",border:"none",borderRadius:11,padding:13,fontWeight:800,cursor:"pointer",fontSize:14}}>저장</button><button onClick={()=>{setEditing(null);setForm({});}} style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:11,padding:"13px 18px",cursor:"pointer",color:C.textMid,fontSize:13}}>취소</button></div>
        </div>
      </Overlay>)}
    </div>
  );
}

function HwAcc({subjectId,subjectData,hwTypes,onToggle,onToggleAll}) {
  const [open,setOpen]=useState({});
  return (
    <div style={{display:"flex",flexDirection:"column",gap:8}}>
      {hwTypes.map(type=>{
        const done=Array.from({length:type.count},(_,i)=>subjectData?.hw?.[type.id]?.[i]).filter(Boolean).length;
        const isOpen=open[type.id],isG=type.id==="기출";
        return (<div key={type.id} style={{border:`1px solid ${C.border}`,borderRadius:10,overflow:"hidden"}}>
          <div style={{display:"flex"}}>
            <button onClick={()=>setOpen(p=>({...p,[type.id]:!p[type.id]}))} style={{flex:1,display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 14px",background:isOpen?C.navy:C.card,border:"none",cursor:"pointer"}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}><span style={{background:isOpen?C.accent:C.bg,color:isOpen?C.navy:C.blue,borderRadius:6,padding:"2px 8px",fontSize:11,fontWeight:700}}>{type.count}개</span><span style={{fontWeight:700,color:isOpen?"#fff":C.text,fontSize:14}}>{type.name}</span></div>
              <div style={{display:"flex",alignItems:"center",gap:12}}><span style={{fontSize:12,color:isOpen?C.accentSoft:C.textLight}}>{done}/{type.count}</span><span style={{color:isOpen?C.accent:C.textLight,fontSize:18,transform:isOpen?"rotate(180deg)":"none",transition:"transform .2s"}}>▾</span></div>
            </button>
            {onToggleAll&&<div style={{display:"flex"}}>
              <button onClick={()=>onToggleAll(type.id,true)} style={{padding:"0 10px",background:C.success+"18",border:`1px solid ${C.success}33`,borderLeft:"none",cursor:"pointer",fontSize:11,color:C.success,fontWeight:700,whiteSpace:"nowrap"}}>전체✓</button>
              <button onClick={()=>onToggleAll(type.id,false)} style={{padding:"0 10px",background:"#f5f5f5",border:`1px solid ${C.border}`,borderLeft:"none",cursor:"pointer",fontSize:11,color:C.textLight,fontWeight:700}}>해제</button>
            </div>}
          </div>
          {isOpen&&(<div style={{padding:"12px 14px",background:"#FAFBFE",display:"grid",gridTemplateColumns:isG?"repeat(auto-fill,minmax(108px,1fr))":"repeat(auto-fill,minmax(76px,1fr))",gap:6}}>
            {Array.from({length:type.count},(_,i)=>{
              const checked=!!subjectData?.hw?.[type.id]?.[i],label=isG?(GICHUL[i]||`${i+1}번`):`${i+1}번`;
              return (<div key={i} style={{display:"contents"}}>{isG&&i>0&&i%2===0&&i<12&&<div style={{gridColumn:"1/-1",height:1,background:C.border}}/>}<button onClick={()=>onToggle&&onToggle(subjectId,type.id,i)} style={{padding:"9px 6px",borderRadius:8,border:`2px solid ${checked?C.blue:C.border}`,background:checked?C.blue:C.card,cursor:"pointer",display:"flex",flexDirection:"column",alignItems:"center",gap:3,transition:"all .15s"}}><span style={{fontSize:14}}>{checked?"✓":"○"}</span><span style={{fontSize:10,fontWeight:700,color:checked?"#fff":C.textMid,whiteSpace:"nowrap",textAlign:"center",lineHeight:1.3}}>{label}</span></button></div>);
            })}
          </div>)}
        </div>);
      })}
    </div>
  );
}

function InfoForm({info,onChange,allClasses}) {
  const upd=(k,v)=>onChange({...info,[k]:v});
  const toggleSess=sid=>{const cur=info.passedSessions||[];upd("passedSessions",cur.includes(sid)?cur.filter(s=>s!==sid):[...cur,sid]);};
  return (
    <div style={{display:"flex",flexDirection:"column",gap:16}}>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(140px,1fr))",gap:12}}>
        <div><label style={{fontSize:11,fontWeight:600,color:C.textMid,display:"block",marginBottom:5}}>반</label><select value={info.className} onChange={e=>upd("className",e.target.value)} style={{width:"100%",padding:"9px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none"}}>{allClasses.map(c=><option key={c}>{c}</option>)}</select></div>
        <div><label style={{fontSize:11,fontWeight:600,color:C.textMid,display:"block",marginBottom:5}}>이름</label><input value={info.name||""} onChange={e=>upd("name",e.target.value)} style={{width:"100%",padding:"9px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",boxSizing:"border-box"}}/></div>
        <div><label style={{fontSize:11,fontWeight:600,color:C.textMid,display:"block",marginBottom:5}}>년생</label><input value={info.birthYear||""} onChange={e=>upd("birthYear",e.target.value)} placeholder="예: 92년생" style={{width:"100%",padding:"9px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",boxSizing:"border-box"}}/></div>
      </div>
      <div style={{display:"flex",gap:24,flexWrap:"wrap"}}><Tog value={info.isPreArch||false} onChange={v=>upd("isPreArch",v)} label="예비건축사"/><Tog value={info.isWorking||false} onChange={v=>upd("isWorking",v)} label="재직 중"/></div>
      <div><label style={{fontSize:11,fontWeight:600,color:C.textMid,display:"block",marginBottom:5}}>합격 목표</label><input value={info.goal||""} onChange={e=>upd("goal",e.target.value)} placeholder="예: 2026년 건축사 합격" style={{width:"100%",padding:"9px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",boxSizing:"border-box"}}/></div>
      <div><label style={{fontSize:11,fontWeight:600,color:C.textMid,display:"block",marginBottom:5}}>📌 빠른 메모</label><input value={info.quickMemo||""} onChange={e=>upd("quickMemo",e.target.value)} placeholder="특이사항..." style={{width:"100%",padding:"9px 12px",borderRadius:9,border:`1.5px solid ${C.warn}60`,fontSize:13,outline:"none",boxSizing:"border-box"}}/></div>
      <div>
        <div style={{fontSize:11,fontWeight:600,color:C.textMid,marginBottom:8}}>기존 합격 과목</div>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>{SESSIONS.map(sess=>{const passed=(info.passedSessions||[]).includes(sess.id);return(<button key={sess.id} onClick={()=>toggleSess(sess.id)} style={{padding:"7px 16px",borderRadius:10,border:`2px solid ${passed?C.passed:C.border}`,background:passed?C.passed+"18":C.card,color:passed?C.passed:C.textMid,fontWeight:700,cursor:"pointer",fontSize:13}}>{passed&&"✓ "}{sess.label}</button>);})}</div>
      </div>
    </div>
  );
}

function IndividualSchedulePanel({student,onUpdate,readOnly}) {
  const cs=student.info.classSchedule||{weekday:6,time:"09:00",startDate:"2026-04-04",holidays:[]};
  const [newHoliday,setNewHoliday]=useState("");
  const dates=genClassDates(cs);
  const addH=()=>{if(!newHoliday)return;onUpdate("holidays",[...(cs.holidays||[]),newHoliday]);setNewHoliday("");};
  const removeH=d=>onUpdate("holidays",(cs.holidays||[]).filter(h=>h!==d));
  return (
    <div style={{background:C.card,borderRadius:14,padding:20,border:`1.5px solid ${C.accent}60`,marginBottom:16}}>
      <SecT>⚙️ 개인 수업 일정 <span style={{fontSize:11,color:C.textLight,fontWeight:400}}>— {student.info.name}님</span></SecT>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:12,marginBottom:12}}>
        <div><label style={{fontSize:11,fontWeight:700,color:C.textMid,display:"block",marginBottom:6}}>수업 요일</label><div style={{display:"flex",gap:4,flexWrap:"wrap"}}>{WEEKDAY_KR.map((d,i)=>(<button key={i} onClick={()=>!readOnly&&onUpdate("weekday",i)} style={{padding:"5px 8px",borderRadius:7,border:`1.5px solid ${cs.weekday===i?C.blue:C.border}`,background:cs.weekday===i?C.blue:C.card,color:cs.weekday===i?"#fff":C.textMid,fontWeight:cs.weekday===i?800:400,cursor:"pointer",fontSize:11}}>{d}</button>))}</div></div>
        <div><label style={{fontSize:11,fontWeight:700,color:C.textMid,display:"block",marginBottom:6}}>수업 시간</label><input type="time" value={cs.time||"09:00"} onChange={e=>!readOnly&&onUpdate("time",e.target.value)} disabled={readOnly} style={{padding:"8px 12px",borderRadius:8,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",fontWeight:700,color:C.navy}}/></div>
        <div><label style={{fontSize:11,fontWeight:700,color:C.textMid,display:"block",marginBottom:6}}>첫 수업 날짜</label><input type="date" value={cs.startDate||"2026-04-04"} min="2026-04-01" max="2026-09-12" onChange={e=>!readOnly&&onUpdate("startDate",e.target.value)} disabled={readOnly} style={{padding:"8px 12px",borderRadius:8,border:`1.5px solid ${C.border}`,fontSize:12,outline:"none",color:C.navy}}/></div>
      </div>
      {dates.length>0&&<div style={{background:C.bg,borderRadius:9,padding:"8px 12px",marginBottom:10,fontSize:11,color:C.textMid}}>수업일 {dates.length}회 · {WEEKDAY_KR[cs.weekday??6]}요일 {cs.time||""}</div>}
      <div style={{borderTop:`1px solid ${C.border}`,paddingTop:10}}>
        <div style={{fontSize:11,fontWeight:700,color:C.textMid,marginBottom:6}}>🚫 휴강일</div>
        {!readOnly&&<div style={{display:"flex",gap:8,marginBottom:8}}><input type="date" value={newHoliday} min="2026-04-01" max="2026-09-12" onChange={e=>setNewHoliday(e.target.value)} style={{padding:"6px 10px",borderRadius:8,border:`1.5px solid ${C.border}`,fontSize:12,outline:"none",color:C.navy}}/><button onClick={addH} style={{background:C.danger,color:"#fff",border:"none",borderRadius:7,padding:"6px 12px",fontWeight:700,cursor:"pointer",fontSize:12}}>추가</button></div>}
        <div style={{display:"flex",flexWrap:"wrap",gap:5}}>{(cs.holidays||[]).length===0&&<span style={{fontSize:11,color:C.textLight}}>없음</span>}{[...(cs.holidays||[])].sort().map(d=>(<span key={d} style={{background:"#FEF2F2",border:`1px solid ${C.danger}44`,borderRadius:6,padding:"3px 9px",fontSize:11,color:C.danger,fontWeight:700,display:"flex",alignItems:"center",gap:4}}>🚫 {d}{!readOnly&&<button onClick={()=>removeH(d)} style={{background:"none",border:"none",cursor:"pointer",color:C.danger,fontSize:12,fontWeight:900,lineHeight:1}}>×</button>}</span>))}</div>
      </div>
    </div>
  );
}

function ClassScheduleTab({allCls,classSchedules,onSave}) {
  const filtered=allCls.filter(c=>c!==INDIVIDUAL_CLASS);
  const [selCls,setSelCls]=useState(filtered[0]||"");
  const [newHoliday,setNewHoliday]=useState("");
  const sched=classSchedules[selCls]||{weekday:6,time:"09:00",startDate:"2026-04-04",holidays:[]};
  const updS=(k,v)=>onSave({...classSchedules,[selCls]:{...sched,[k]:v}});
  const dates=genClassDates(sched);
  return (
    <div>
      <div style={{display:"flex",gap:5,flexWrap:"wrap",marginBottom:14}}>{filtered.map(c=>(<button key={c} onClick={()=>setSelCls(c)} style={{padding:"6px 12px",borderRadius:8,border:`1.5px solid ${selCls===c?C.blue:C.border}`,background:selCls===c?C.blue:C.card,color:selCls===c?"#fff":C.textMid,fontWeight:selCls===c?700:400,cursor:"pointer",fontSize:12}}>{c}</button>))}</div>
      {selCls&&<div style={{background:C.bg,borderRadius:12,padding:16,border:`1px solid ${C.border}`}}>
        <div style={{fontSize:13,fontWeight:800,color:C.navy,marginBottom:12}}>{selCls} 수업 설정</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:12,marginBottom:12}}>
          <div><label style={{fontSize:11,fontWeight:700,color:C.textMid,display:"block",marginBottom:6}}>요일</label><div style={{display:"flex",gap:4,flexWrap:"wrap"}}>{WEEKDAY_KR.map((d,i)=>(<button key={i} onClick={()=>updS("weekday",i)} style={{padding:"4px 8px",borderRadius:6,border:`1.5px solid ${sched.weekday===i?C.blue:C.border}`,background:sched.weekday===i?C.blue:C.card,color:sched.weekday===i?"#fff":C.textMid,fontWeight:sched.weekday===i?800:400,cursor:"pointer",fontSize:11}}>{d}</button>))}</div></div>
          <div><label style={{fontSize:11,fontWeight:700,color:C.textMid,display:"block",marginBottom:6}}>시간</label><input type="time" value={sched.time||"09:00"} onChange={e=>updS("time",e.target.value)} style={{padding:"8px 12px",borderRadius:8,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",fontWeight:700,color:C.navy}}/></div>
          <div><label style={{fontSize:11,fontWeight:700,color:C.textMid,display:"block",marginBottom:6}}>첫 수업</label><input type="date" value={sched.startDate||"2026-04-04"} min="2026-04-01" max="2026-09-12" onChange={e=>updS("startDate",e.target.value)} style={{padding:"8px 12px",borderRadius:8,border:`1.5px solid ${C.border}`,fontSize:12,outline:"none",color:C.navy}}/></div>
        </div>
        {dates.length>0&&<div style={{marginBottom:10,fontSize:11,color:C.textMid}}>수업일 {dates.length}회 · {dates[0]} ~ {dates[dates.length-1]}</div>}
        <div style={{borderTop:`1px solid ${C.border}`,paddingTop:10}}>
          <div style={{fontSize:11,fontWeight:700,color:C.textMid,marginBottom:6}}>🚫 휴강일</div>
          <div style={{display:"flex",gap:8,marginBottom:8}}><input type="date" value={newHoliday} min="2026-04-01" max="2026-09-12" onChange={e=>setNewHoliday(e.target.value)} style={{padding:"6px 10px",borderRadius:8,border:`1.5px solid ${C.border}`,fontSize:12,outline:"none",color:C.navy}}/><button onClick={()=>{if(!newHoliday)return;updS("holidays",[...(sched.holidays||[]),newHoliday]);setNewHoliday("");}} style={{background:C.danger,color:"#fff",border:"none",borderRadius:7,padding:"6px 12px",fontWeight:700,cursor:"pointer",fontSize:12}}>추가</button></div>
          <div style={{display:"flex",flexWrap:"wrap",gap:5}}>{(sched.holidays||[]).length===0&&<span style={{fontSize:11,color:C.textLight}}>없음</span>}{[...(sched.holidays||[])].sort().map(d=>(<span key={d} style={{background:"#FEF2F2",border:`1px solid ${C.danger}44`,borderRadius:6,padding:"3px 9px",fontSize:11,color:C.danger,fontWeight:700,display:"flex",alignItems:"center",gap:4}}>🚫 {d}<button onClick={()=>updS("holidays",(sched.holidays||[]).filter(h=>h!==d))} style={{background:"none",border:"none",cursor:"pointer",color:C.danger,fontSize:12,fontWeight:900,lineHeight:1}}>×</button></span>))}</div>
        </div>
        <div style={{fontSize:11,color:C.textLight,marginTop:10}}>💡 개인과외 일정은 수강생 상세에서 설정해요</div>
      </div>}
    </div>
  );
}

function HwManageTab({hwTypes,onSave}) {
  const [newName,setNewName]=useState(""),[newCount,setNewCount]=useState(5),[msg,setMsg]=useState("");
  const updType=(id,k,v)=>onSave(hwTypes.map(t=>t.id===id?{...t,[k]:v}:t));
  const addType=()=>{ const name=newName.trim();if(!name||hwTypes.find(t=>t.name===name)){setMsg("이름을 확인해주세요");setTimeout(()=>setMsg(""),2000);return;} onSave([...hwTypes,{id:"custom_"+uid(),name,count:Number(newCount)||5}]);setNewName("");setNewCount(5);setMsg("✅");setTimeout(()=>setMsg(""),2000); };
  const BUILT_IN=["이해","기초","집중","기출","심화"];
  return (
    <div>
      {msg&&<div style={{background:msg.startsWith("✅")?"#ECFDF5":"#FEF2F2",borderRadius:10,padding:"9px 14px",fontSize:12,color:msg.startsWith("✅")?C.success:C.danger,marginBottom:14}}>{msg}</div>}
      <div style={{fontSize:11,color:C.textMid,marginBottom:12}}>📌 전체 반 공통 적용 · Supabase 저장</div>
      <div style={{display:"flex",flexDirection:"column",gap:8,marginBottom:16,maxHeight:300,overflowY:"auto"}}>
        {hwTypes.map(t=>(<div key={t.id} style={{display:"flex",alignItems:"center",gap:10,background:C.bg,borderRadius:9,padding:"10px 14px",border:`1px solid ${C.border}`}}>
          <div style={{flex:1}}>{BUILT_IN.includes(t.id)?<span style={{fontSize:13,fontWeight:700,color:C.text}}>{t.name}</span>:<input value={t.name} onChange={e=>updType(t.id,"name",e.target.value)} style={{fontSize:13,fontWeight:700,color:C.text,border:"none",background:"transparent",outline:"none",width:"100%"}}/>}</div>
          <div style={{display:"flex",alignItems:"center",gap:6}}>
            <button onClick={()=>t.count>1&&updType(t.id,"count",t.count-1)} style={{width:24,height:24,borderRadius:6,border:`1px solid ${C.border}`,background:C.card,cursor:"pointer",fontSize:14,fontWeight:700,color:C.textMid,display:"flex",alignItems:"center",justifyContent:"center"}}>−</button>
            <span style={{fontSize:14,fontWeight:800,color:C.navy,minWidth:24,textAlign:"center"}}>{t.count}</span>
            <button onClick={()=>updType(t.id,"count",t.count+1)} style={{width:24,height:24,borderRadius:6,border:`1px solid ${C.border}`,background:C.card,cursor:"pointer",fontSize:14,fontWeight:700,color:C.textMid,display:"flex",alignItems:"center",justifyContent:"center"}}>+</button>
          </div>
          {!BUILT_IN.includes(t.id)&&<button onClick={()=>onSave(hwTypes.filter(x=>x.id!==t.id))} style={{background:"none",border:`1px solid ${C.danger}44`,borderRadius:7,padding:"4px 10px",cursor:"pointer",fontSize:11,color:C.danger}}>삭제</button>}
        </div>))}
      </div>
      <div style={{fontSize:13,fontWeight:700,color:C.navy,marginBottom:8}}>+ 새 문제 유형</div>
      <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:10}}>
        <input value={newName} onChange={e=>setNewName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addType()} placeholder="예: 실전문제" style={{flex:1,minWidth:120,padding:"9px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none"}}/>
        <input type="number" min="1" max="50" value={newCount} onChange={e=>setNewCount(e.target.value)} style={{width:64,padding:"9px 8px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,textAlign:"center",outline:"none"}}/>
        <button onClick={addType} style={{background:C.blue,color:"#fff",border:"none",borderRadius:9,padding:"9px 16px",fontWeight:700,cursor:"pointer",fontSize:13}}>추가</button>
      </div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:12,fontWeight:700,color:C.navy}}>총 {hwTypes.reduce((s,t)=>s+t.count,0)}문제</span>
        <button onClick={()=>onSave(HW_DEFAULT)} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:8,padding:"6px 12px",cursor:"pointer",fontSize:11,color:C.textMid}}>🔄 기본값 초기화</button>
      </div>
    </div>
  );
}

function RosterImportTab({students,setStudents,customClasses,setCustomClasses,classTeachers,setClassTeachers,teacherNames,setTeacherNames}) {
  const [rows,setRows]=useState([]), [msg,setMsg]=useState(""), [busy,setBusy]=useState(false), [mode,setMode]=useState("merge");
  const pick=(row,keys)=>{ for(const k of Object.keys(row)){ const c=k.replace(/\s/g,""); if(keys.some(w=>c.includes(w))) return String(row[k]).trim(); } return ""; };
  const onFile=async e=>{
    const f=e.target.files&&e.target.files[0]; if(!f)return;
    try{
      const wb=XLSX.read(await f.arrayBuffer(),{type:"array"});
      const json=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:""});
      const parsed=json.map(r=>({name:pick(r,["이름","성명"]),cls:pick(r,["반"])||"미배정",teacher:pick(r,["강사","선생","건축사"])})).filter(r=>r.name);
      setRows(parsed); setMsg(parsed.length?`${parsed.length}명을 읽었어요. 아래에서 방식을 고르고 적용하세요.`:"이름 열을 찾지 못했어요. 첫 줄에 '이름', '반' 열이 있는지 확인해주세요.");
    }catch{ setMsg("파일을 읽지 못했어요. .xlsx 또는 .csv인지 확인해주세요."); }
    e.target.value="";
  };
  const backup=()=>{ const blob=new Blob([JSON.stringify(students)],{type:"application/json"}); const a=document.createElement("a"); a.href=URL.createObjectURL(blob); a.download="수강생_백업_"+new Date().toISOString().slice(0,10)+".json"; a.click(); };
  const apply=async()=>{
    if(!rows.length)return;
    if(mode==="replace"&&!window.confirm(`현재 수강생 ${students.length}명의 출석·숙제 기록이 모두 삭제되고 ${rows.length}명으로 교체됩니다. 백업 파일을 먼저 내려받으셨나요? 계속할까요?`))return;
    setBusy(true);
    try{
      let base=students;
      if(mode==="replace"){ for(const st of students){ await sbRemove(st.id); } base=[]; }
      const have=new Set(base.map(x=>x.info.name+"|"+x.info.className));
      const added=[];
      rows.forEach(r=>{ if(have.has(r.name+"|"+r.cls))return; have.add(r.name+"|"+r.cls); const ns=makeStudent(uid()); ns.info.name=r.name; ns.info.className=r.cls; added.push(ns); });
      for(const ns of added){ await sbSave(ns.id,ns); }
      setStudents([...base,...added]);
      const classes=[...new Set(rows.map(r=>r.cls))];
      const newCustom=[...new Set([...customClasses,...classes])]; setCustomClasses(newCustom); lsSet("sj_custom_classes",newCustom); await sbSetCfg("sj_custom_classes",JSON.stringify(newCustom));
      const ut={...classTeachers}; const tn=[...teacherNames];
      rows.forEach(r=>{ if(r.teacher){ ut[r.cls]=r.teacher; if(!tn.includes(r.teacher))tn.push(r.teacher); } });
      setClassTeachers(ut); lsSet("sj_class_teachers",ut); await sbSetCfg("sj_class_teachers",JSON.stringify(ut));
      setTeacherNames(tn); lsSet("sj_teacher_names",tn); await sbSetCfg("sj_teacher_names",JSON.stringify(tn));
      setMsg(`✅ 완료: ${mode==="replace"?"전체 교체 — ":""}${added.length}명 추가 (총 ${base.length+added.length}명)`); setRows([]);
    }catch(err){ setMsg("적용 중 오류가 발생했어요: "+String(err)); }
    setBusy(false);
  };
  const byCls={}; rows.forEach(r=>{byCls[r.cls]=(byCls[r.cls]||0)+1;});
  const bs={padding:"8px 12px",borderRadius:8,border:`1.5px solid ${C.blue}`,fontSize:12,fontWeight:700,cursor:"pointer"};
  return (<div>
    <div style={{fontSize:12,color:C.textMid,marginBottom:10,lineHeight:1.6}}>엑셀 첫 줄에 <b>이름, 반, 강사</b> 열을 만들어 올리세요. (이름·반 필수, 강사는 선택 — 있으면 반 배정에 자동 반영)</div>
    <div style={{display:"flex",gap:8,marginBottom:10}}>
      <button onClick={()=>setMode("merge")} style={{...bs,background:mode==="merge"?C.blue:"#fff",color:mode==="merge"?"#fff":C.blue}}>추가 (기존 유지)</button>
      <button onClick={()=>setMode("replace")} style={{...bs,background:mode==="replace"?C.danger:"#fff",color:mode==="replace"?"#fff":C.danger,borderColor:C.danger}}>전체 교체</button>
    </div>
    {mode==="replace"&&<div style={{fontSize:11,color:C.danger,marginBottom:8}}>⚠️ 전체 교체는 기존 수강생의 출석·숙제·상담 기록을 모두 삭제해요. 먼저 백업하세요.</div>}
    <div style={{display:"flex",gap:8,marginBottom:10}}>
      <label style={{...bs,background:C.blue,color:"#fff",display:"inline-block"}}>엑셀 선택<input type="file" accept=".xlsx,.xls,.csv" onChange={onFile} style={{display:"none"}}/></label>
      <button onClick={backup} style={{...bs,background:"#fff",color:C.blue}}>현재 명단 백업(JSON)</button>
    </div>
    {msg&&<div style={{fontSize:12,color:C.textMid,marginBottom:8}}>{msg}</div>}
    {rows.length>0&&(<div>
      <div style={{fontSize:12,color:C.text,marginBottom:6}}>미리보기: {Object.keys(byCls).length}개 반</div>
      <div style={{maxHeight:160,overflowY:"auto",fontSize:11,color:C.textMid,background:C.bg,borderRadius:8,padding:8,marginBottom:10}}>{Object.entries(byCls).map(([k,n])=><div key={k} style={{display:"flex",justifyContent:"space-between"}}><span>{k}</span><span>{n}명</span></div>)}</div>
      <button onClick={apply} disabled={busy} style={{...bs,width:"100%",background:busy?C.border:C.navy,color:"#fff",borderColor:C.navy}}>{busy?"적용 중…":`${rows.length}명 적용하기`}</button>
    </div>)}
  </div>);
}

function SettingsModal({students,setStudents,storedPw,onPwChange,customClasses,setCustomClasses,classTeachers,setClassTeachers,teacherNames,setTeacherNames,classSchedules,onScheduleSave,hwTypes,onHwSave,allCls,onClose}) {
  const [tab,setTab]=useState("schedule");
  const [pwF,setPwF]=useState({cur:"",nw:"",con:""}), [pwMsg,setPwMsg]=useState("");
  const [newCls,setNewCls]=useState(""), [clsMsg,setClsMsg]=useState(""), [renClsIdx,setRenClsIdx]=useState(null);
  const [newTeacher,setNewTeacher]=useState(""), [tMsg,setTMsg]=useState(""), [editTIdx,setEditTIdx]=useState(null);
  const allClsList=useMemo(()=>[...new Set([...students.map(s=>s.info.className),...customClasses])].sort((a,b)=>a.localeCompare(b,"ko")),[students,customClasses]);
  const savePw=async()=>{ if(pwF.nw.length<4){setPwMsg("4자 이상");return;} if(pwF.nw!==pwF.con){setPwMsg("비밀번호 불일치");return;} if(await dashMode()){ if(pwF.cur!==(storedPw||DEFAULT_PW)){setPwMsg("현재 비밀번호 오류");return;} lsSet("sj_pw",pwF.nw);await sbSetCfg("teacher_password",pwF.nw);onPwChange(pwF.nw); } else { try{await dCall("sj_dash_change_pw",{p_old:pwF.cur,p_new:pwF.nw});}catch{setPwMsg("현재 비밀번호 오류");return;} } setPwMsg("✅");setTimeout(()=>{setPwF({cur:"",nw:"",con:""});setPwMsg("");},2000); };
  const addCls=()=>{ const n=newCls.trim();if(!n||allClsList.includes(n)){setClsMsg("이름 확인");setTimeout(()=>setClsMsg(""),2000);return;} const u=[...customClasses,n];setCustomClasses(u);lsSet("sj_custom_classes",u);sbSetCfg("sj_custom_classes",JSON.stringify(u)).catch(()=>{});setNewCls("");setClsMsg("✅");setTimeout(()=>setClsMsg(""),2000); };
  const doRenCls=(old,nw)=>{ if(!nw.trim()||nw.trim()===old){setRenClsIdx(null);return;} setStudents(prev=>prev.map(s=>s.info.className===old?{...s,info:{...s.info,className:nw.trim()}}:s));const uc=customClasses.map(c=>c===old?nw.trim():c);setCustomClasses(uc);lsSet("sj_custom_classes",uc);sbSetCfg("sj_custom_classes",JSON.stringify(uc)).catch(()=>{});const ut={...classTeachers};if(ut[old]){ut[nw.trim()]=ut[old];delete ut[old];}setClassTeachers(ut);lsSet("sj_class_teachers",ut);sbSetCfg("sj_class_teachers",JSON.stringify(ut)).catch(()=>{});setRenClsIdx(null);setClsMsg("✅");setTimeout(()=>setClsMsg(""),2000); };
  const delCls=cls=>{ if(students.filter(s=>s.info.className===cls).length>0){setClsMsg("수강생 있어 삭제 불가");setTimeout(()=>setClsMsg(""),2000);return;} const u=customClasses.filter(c=>c!==cls);setCustomClasses(u);lsSet("sj_custom_classes",u);sbSetCfg("sj_custom_classes",JSON.stringify(u)).catch(()=>{}); };
  const addTeacher=()=>{ const n=newTeacher.trim();if(!n||teacherNames.includes(n)){setTMsg("확인 필요");setTimeout(()=>setTMsg(""),2000);return;} const u=[...teacherNames,n];setTeacherNames(u);lsSet("sj_teacher_names",u);sbSetCfg("sj_teacher_names",JSON.stringify(u)).catch(()=>{});setNewTeacher("");setTMsg("✅");setTimeout(()=>setTMsg(""),2000); };
  const doRenTeacher=(old,nw)=>{ if(!nw.trim()||nw.trim()===old){setEditTIdx(null);return;} const u=teacherNames.map(t=>t===old?nw.trim():t);setTeacherNames(u);lsSet("sj_teacher_names",u);sbSetCfg("sj_teacher_names",JSON.stringify(u)).catch(()=>{});const ut={};Object.entries(classTeachers).forEach(([k,v])=>{ut[k]=v===old?nw.trim():v;});setClassTeachers(ut);lsSet("sj_class_teachers",ut);sbSetCfg("sj_class_teachers",JSON.stringify(ut)).catch(()=>{});setEditTIdx(null);setTMsg("✅");setTimeout(()=>setTMsg(""),2000); };
  const delTeacher=n=>{ const u=teacherNames.filter(t=>t!==n);setTeacherNames(u);lsSet("sj_teacher_names",u);sbSetCfg("sj_teacher_names",JSON.stringify(u)).catch(()=>{});const ut={};Object.entries(classTeachers).forEach(([k,v])=>{if(v!==n)ut[k]=v;});setClassTeachers(ut);lsSet("sj_class_teachers",ut);sbSetCfg("sj_class_teachers",JSON.stringify(ut)).catch(()=>{}); };
  const RenIn=({init,onDone,onCancel})=>{const[v,sv]=useState(init);return(<><input value={v} onChange={e=>sv(e.target.value)} autoFocus onKeyDown={e=>{if(e.key==="Enter")onDone(v);if(e.key==="Escape")onCancel();}} style={{flex:1,padding:"6px 10px",borderRadius:7,border:`1.5px solid ${C.blue}`,fontSize:13,outline:"none"}}/><button onClick={()=>onDone(v)} style={{background:C.success,color:"#fff",border:"none",borderRadius:7,padding:"6px 12px",fontWeight:700,cursor:"pointer",fontSize:12}}>저장</button><button onClick={onCancel} style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:7,padding:"6px 10px",cursor:"pointer",fontSize:12,color:C.textMid}}>취소</button></>);};
  const TABS=[["schedule","📅 수업 일정"],["hw","📝 문제 관리"],["teacher_mgmt","👨‍🏫 건축사 관리"],["class_teacher","🔗 반 배정"],["class","🏛 반 관리"],["roster","📥 명단 업로드"],["pw","🔑 비밀번호"]];
  return (
    <Overlay onClose={onClose} maxW={520}>
      <OHead title="⚙️ 설정" onClose={onClose}/>
      <div style={{display:"flex",borderBottom:`1px solid ${C.border}`,overflowX:"auto"}}>{TABS.map(([k,l])=>(<button key={k} onClick={()=>setTab(k)} style={{flexShrink:0,padding:"10px 12px",border:"none",background:"none",cursor:"pointer",fontWeight:tab===k?800:400,color:tab===k?C.blue:C.textLight,borderBottom:`2.5px solid ${tab===k?C.blue:"transparent"}`,fontSize:11,whiteSpace:"nowrap"}}>{l}</button>))}</div>
      <div style={{padding:24}}>
        {tab==="schedule"&&<ClassScheduleTab allCls={allClsList} classSchedules={classSchedules} onSave={onScheduleSave}/>}
        {tab==="hw"&&<HwManageTab hwTypes={hwTypes} onSave={onHwSave}/>}
        {tab==="roster"&&<RosterImportTab students={students} setStudents={setStudents} customClasses={customClasses} setCustomClasses={setCustomClasses} classTeachers={classTeachers} setClassTeachers={setClassTeachers} teacherNames={teacherNames} setTeacherNames={setTeacherNames}/>}
        {tab==="teacher_mgmt"&&(<div>
          {tMsg&&<div style={{background:tMsg.startsWith("✅")?"#ECFDF5":"#FEF2F2",borderRadius:10,padding:"9px 14px",fontSize:12,color:tMsg.startsWith("✅")?C.success:C.danger,marginBottom:14}}>{tMsg}</div>}
          <div style={{display:"flex",gap:8,marginBottom:12}}><input value={newTeacher} onChange={e=>setNewTeacher(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addTeacher()} placeholder="건축사 이름" style={{flex:1,padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none"}}/><button onClick={addTeacher} style={{background:C.blue,color:"#fff",border:"none",borderRadius:9,padding:"10px 16px",fontWeight:700,cursor:"pointer",fontSize:13}}>추가</button></div>
          <div style={{display:"flex",flexDirection:"column",gap:6,maxHeight:320,overflowY:"auto"}}>
            {teacherNames.map((t,i)=>{const cnt=Object.values(classTeachers).filter(v=>v===t).length,stuCnt=students.filter(s=>classTeachers[s.info.className]===t).length;return(<div key={t} style={{display:"flex",alignItems:"center",gap:8,background:C.bg,borderRadius:9,padding:"10px 12px",border:`1px solid ${C.border}`}}>{editTIdx===i?<RenIn init={t} onDone={nw=>doRenTeacher(t,nw)} onCancel={()=>setEditTIdx(null)}/>:<><div style={{flex:1}}><span style={{fontSize:13,fontWeight:700,color:C.text}}>{t}</span><span style={{fontSize:11,color:C.textLight,marginLeft:8}}>{cnt}개반 · {stuCnt}명</span></div><button onClick={()=>setEditTIdx(i)} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:7,padding:"5px 10px",cursor:"pointer",fontSize:11,color:C.textMid}}>✏️</button><button onClick={()=>delTeacher(t)} style={{background:"none",border:`1px solid ${C.danger}44`,borderRadius:7,padding:"5px 10px",cursor:"pointer",fontSize:11,color:C.danger}}>삭제</button></>}</div>);
            })}
          </div>
        </div>)}
        {tab==="class_teacher"&&(<div>
          <div style={{fontSize:12,color:C.textMid,marginBottom:12}}>반별 담당 건축사 연결</div>
          <div style={{display:"flex",flexDirection:"column",gap:8,maxHeight:400,overflowY:"auto"}}>
            {allClsList.map(cls=>(<div key={cls} style={{display:"flex",alignItems:"center",gap:10,background:C.bg,borderRadius:9,padding:"9px 12px",border:`1px solid ${C.border}`}}><span style={{fontWeight:700,fontSize:13,color:C.text,width:72,flexShrink:0}}>{cls}</span><select value={classTeachers[cls]||""} onChange={e=>{const u={...classTeachers,[cls]:e.target.value};setClassTeachers(u);lsSet("sj_class_teachers",u);sbSetCfg("sj_class_teachers",JSON.stringify(u)).catch(()=>{});}} style={{flex:1,padding:"7px 10px",borderRadius:7,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none"}}><option value="">미배정</option>{teacherNames.map(t=><option key={t} value={t}>{t}</option>)}</select><span style={{fontSize:11,color:C.textLight,flexShrink:0}}>{students.filter(s=>s.info.className===cls).length}명</span></div>))}
          </div>
        </div>)}
        {tab==="class"&&(<div>
          {clsMsg&&<div style={{background:clsMsg.startsWith("✅")?"#ECFDF5":"#FEF2F2",borderRadius:10,padding:"9px 14px",fontSize:12,color:clsMsg.startsWith("✅")?C.success:C.danger,marginBottom:14}}>{clsMsg}</div>}
          <div style={{display:"flex",gap:8,marginBottom:12}}><input value={newCls} onChange={e=>setNewCls(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addCls()} placeholder="예: W반" style={{flex:1,padding:"10px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none"}}/><button onClick={addCls} style={{background:C.blue,color:"#fff",border:"none",borderRadius:9,padding:"10px 16px",fontWeight:700,cursor:"pointer",fontSize:13}}>추가</button></div>
          <div style={{display:"flex",flexDirection:"column",gap:6,maxHeight:300,overflowY:"auto"}}>
            {allClsList.map((cls,idx)=>{const cnt=students.filter(s=>s.info.className===cls).length;return(<div key={cls} style={{display:"flex",alignItems:"center",gap:8,background:C.bg,borderRadius:9,padding:"9px 12px",border:`1px solid ${C.border}`}}>{renClsIdx===idx?<RenIn init={cls} onDone={nw=>doRenCls(cls,nw)} onCancel={()=>setRenClsIdx(null)}/>:<><div style={{flex:1}}><span style={{fontWeight:700,fontSize:13,color:C.text}}>{cls}</span><span style={{fontSize:11,color:C.textLight,marginLeft:8}}>{cnt}명</span>{classTeachers[cls]&&<span style={{fontSize:10,color:C.textMid,marginLeft:8}}>👨‍🏫 {classTeachers[cls]}</span>}</div><button onClick={()=>setRenClsIdx(idx)} style={{background:"none",border:`1px solid ${C.border}`,borderRadius:7,padding:"5px 10px",cursor:"pointer",fontSize:11,color:C.textMid}}>✏️</button>{cnt===0&&<button onClick={()=>delCls(cls)} style={{background:"none",border:`1px solid ${C.danger}44`,borderRadius:7,padding:"5px 10px",cursor:"pointer",fontSize:11,color:C.danger}}>삭제</button>}</>}</div>);
            })}
          </div>
        </div>)}
        {tab==="pw"&&(<div>
          {pwMsg&&<div style={{background:pwMsg.startsWith("✅")?"#ECFDF5":"#FEF2F2",borderRadius:10,padding:"9px 14px",fontSize:12,color:pwMsg.startsWith("✅")?C.success:C.danger,marginBottom:14}}>{pwMsg}</div>}
          <div style={{display:"flex",flexDirection:"column",gap:12,marginBottom:20}}>{[["현재 비밀번호","cur"],["새 비밀번호","nw"],["새 비밀번호 확인","con"]].map(([lbl,k])=>(<div key={k}><label style={{fontSize:12,fontWeight:700,color:C.textMid,display:"block",marginBottom:5}}>{lbl}</label><input type="password" value={pwF[k]} onChange={e=>setPwF(f=>({...f,[k]:e.target.value}))} onKeyDown={e=>e.key==="Enter"&&savePw()} style={{width:"100%",padding:"11px 14px",borderRadius:10,border:`1.5px solid ${C.border}`,fontSize:14,outline:"none",boxSizing:"border-box"}}/></div>))}</div>
          <button onClick={savePw} style={{width:"100%",background:C.navy,color:"#fff",border:"none",borderRadius:11,padding:13,fontWeight:800,cursor:"pointer",fontSize:14}}>변경하기</button>
        </div>)}
      </div>
    </Overlay>
  );
}

function LoginScreen({onLogin,storedPw}) {
  const [pw,setPw]=useState(""),[err,setErr]=useState(false),[loading,setLoading]=useState(false),[showPw,setShowPw]=useState(false);
  const tryLogin=async()=>{ if(!pw)return;setLoading(true);const m=await sbLogin(pw);if(m==="ok")onLogin("full");else if(m==="legacy"){let cp=storedPw||DEFAULT_PW;try{const v=await lgGetCfg("teacher_password");if(v)cp=v;}catch{} if(pw===cp)onLogin("full");else{setErr(true);setTimeout(()=>setErr(false),2500);}}else{setErr(m==="locked"?"locked":true);setTimeout(()=>setErr(false),2500);}setLoading(false); };
  return (
    <div style={{minHeight:"100vh",background:`linear-gradient(135deg,${C.navy},#0D1B30)`,display:"flex",alignItems:"center",justifyContent:"center",padding:20,fontFamily:"'Noto Sans KR',sans-serif"}}>
      <div style={{background:C.card,borderRadius:24,padding:"44px 40px",maxWidth:400,width:"100%",boxShadow:"0 24px 80px #00000066"}}>
        <div style={{textAlign:"center",marginBottom:36}}>
          <div style={{width:72,height:72,borderRadius:20,background:C.navy,margin:"0 auto 16px",display:"flex",alignItems:"center",justifyContent:"center",fontSize:36}}>🏛</div>
          <div style={{fontSize:24,fontWeight:900,color:C.navy}}>신전스퀘어</div>
          <div style={{fontSize:12,color:C.textLight,marginTop:4,letterSpacing:2}}>SHINJEON SQUARE</div>
        </div>
        <div style={{marginBottom:20}}>
          <label style={{fontSize:12,fontWeight:700,color:C.textMid,display:"block",marginBottom:8}}>비밀번호</label>
          <div style={{position:"relative"}}>
            <input type={showPw?"text":"password"} value={pw} onChange={e=>setPw(e.target.value)} onKeyDown={e=>e.key==="Enter"&&tryLogin()} placeholder="비밀번호 입력" autoFocus style={{width:"100%",padding:"13px 44px 13px 16px",borderRadius:12,border:`2px solid ${err?C.danger:pw?C.blue:C.border}`,fontSize:16,outline:"none",boxSizing:"border-box",background:err?"#FEF2F2":"#fff"}}/>
            <button onClick={()=>setShowPw(p=>!p)} style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",cursor:"pointer",fontSize:18,color:C.textLight}}>{showPw?"🙈":"👁"}</button>
          </div>
          {err&&<div style={{fontSize:12,color:C.danger,marginTop:6,fontWeight:600}}>{err==="locked"?"⏳ 여러 번 틀려서 잠시 후 다시 시도해주세요":"❌ 비밀번호가 틀렸습니다"}</div>}
        </div>
        <button onClick={tryLogin} disabled={loading||!pw} style={{width:"100%",background:(!pw||loading)?C.border:`linear-gradient(135deg,${C.navy},${C.blue})`,color:"#fff",border:"none",borderRadius:12,padding:"14px",fontWeight:800,fontSize:16,cursor:(!pw||loading)?"not-allowed":"pointer",marginBottom:20}}>{loading?"확인 중…":"로그인"}</button>
        <div style={{borderTop:`1px solid ${C.border}`,paddingTop:16,textAlign:"center"}}><button onClick={()=>onLogin("readonly")} style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:9,padding:"8px 20px",color:C.textMid,cursor:"pointer",fontSize:12,fontWeight:600}}>📄 결과서만 보기</button></div>
      </div>
    </div>
  );
}

function BatchPrintView({students,classTeachers,hwTypes,hwTotal,onClose}) {
  const [mode,setMode]=useState("all"),[val,setVal]=useState(""),[list,setList]=useState([]),[ready,setReady]=useState(false);
  const teacherList=[...new Set(students.map(s=>classTeachers[s.info.className]).filter(Boolean))].sort();
  const classList=[...new Set(students.map(s=>s.info.className))].sort((a,b)=>a.localeCompare(b,"ko"));
  const getList=()=>{ if(mode==="all")return[...students];if(mode==="class")return students.filter(s=>s.info.className===val);if(mode==="teacher")return students.filter(s=>classTeachers[s.info.className]===val);return[]; };
  const hwPct=s=>{ const ids=allSubIds().filter(sid=>!isPassed(sid,s.info));if(!ids.length)return 100;return pct(ids.reduce((a,sid)=>a+calcHw(s.subjects[sid],hwTypes),0),hwTotal*ids.length); };
  const attSt=s=>{ const a=calcAttend(s.attend||{});return{...a,pct:pct(a.out,Math.max(a.total,1))}; };
  return (
    <div style={{minHeight:"100vh",background:C.bg,fontFamily:"'Noto Sans KR',sans-serif"}}>
      <style>{`@media print{.np{display:none!important}.pp{page-break-after:always;}body{background:white!important}@page{margin:15mm}}`}</style>
      <div className="np" style={{background:C.navy,padding:"12px 24px",position:"sticky",top:0,zIndex:100,display:"flex",alignItems:"center",gap:16,flexWrap:"wrap"}}>
        <button onClick={onClose} style={{background:"#ffffff22",border:"none",borderRadius:8,color:"#fff",padding:"7px 14px",cursor:"pointer",fontSize:13,fontWeight:700}}>← 돌아가기</button>
        <div style={{fontSize:16,fontWeight:900,color:"#fff"}}>🖨️ 일괄 결과서 출력</div>
        <div style={{flex:1}}/>{ready&&<span style={{fontSize:13,color:C.accent,fontWeight:700}}>{list.length}명</span>}
        <button onClick={()=>window.print()} disabled={!ready} style={{background:ready?C.accent:C.textLight,color:C.navy,border:"none",borderRadius:9,padding:"9px 20px",fontWeight:800,cursor:ready?"pointer":"not-allowed",fontSize:13}}>🖨️ 인쇄/PDF</button>
      </div>
      <div className="np" style={{maxWidth:700,margin:"0 auto",padding:"24px 16px"}}>
        <div style={{background:C.card,borderRadius:16,padding:24,marginBottom:16,border:`1px solid ${C.border}`}}>
          <div style={{fontSize:15,fontWeight:800,color:C.navy,marginBottom:14}}>출력 범위 선택</div>
          <div style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap"}}>{[["all","📋 전체"],["class","🏛 반별"],["teacher","👨‍🏫 선생님별"]].map(([k,l])=>(<button key={k} onClick={()=>{setMode(k);setVal("");setReady(false);}} style={{padding:"8px 16px",borderRadius:9,border:`1.5px solid ${mode===k?C.blue:C.border}`,background:mode===k?C.blue:C.card,color:mode===k?"#fff":C.textMid,fontWeight:700,cursor:"pointer",fontSize:13}}>{l}</button>))}</div>
          {mode==="class"&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:12}}>{classList.map(c=>(<button key={c} onClick={()=>{setVal(c);setReady(false);}} style={{padding:"6px 12px",borderRadius:8,border:`1.5px solid ${val===c?C.blue:C.border}`,background:val===c?C.blue:C.card,color:val===c?"#fff":C.textMid,fontWeight:val===c?700:400,cursor:"pointer",fontSize:12}}>{c}({students.filter(s=>s.info.className===c).length}명)</button>))}</div>}
          {mode==="teacher"&&<div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:12}}>{teacherList.map(t=>(<button key={t} onClick={()=>{setVal(t);setReady(false);}} style={{padding:"6px 12px",borderRadius:8,border:`1.5px solid ${val===t?C.accent:C.border}`,background:val===t?C.accent:C.card,color:val===t?C.navy:C.textMid,fontWeight:val===t?700:400,cursor:"pointer",fontSize:12}}>👨‍🏫 {t}</button>))}</div>}
          <div style={{display:"flex",alignItems:"center",gap:12}}>
            <span style={{fontSize:13,color:C.textMid}}>대상: <strong>{getList().length}명</strong></span>
            <button onClick={()=>{setList(getList());setReady(true);}} disabled={mode!=="all"&&!val} style={{background:(mode==="all"||val)?C.navy:C.border,color:"#fff",border:"none",borderRadius:10,padding:"10px 20px",fontWeight:800,cursor:(mode==="all"||val)?"pointer":"not-allowed",fontSize:14}}>목록 준비</button>
          </div>
        </div>
        {ready&&<div style={{background:C.card,borderRadius:16,padding:20,border:`1px solid ${C.border}`}}>
          <div style={{fontSize:14,fontWeight:800,color:C.navy,marginBottom:12}}>출력 목록 ({list.length}명)</div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))",gap:8}}>
            {list.map(s=>(<div key={s.id} style={{background:C.bg,borderRadius:9,padding:"10px 12px",border:`1px solid ${C.border}`}}><div style={{fontSize:12,fontWeight:700,color:C.navy}}><span style={{background:C.navy,color:C.accent,borderRadius:4,padding:"1px 5px",fontSize:9,marginRight:4}}>{s.info.className}</span>{s.info.name}</div><div style={{fontSize:10,color:C.textMid,marginTop:3}}>숙제 {hwPct(s)}%</div></div>))}
          </div>
        </div>}
      </div>
      {ready&&list.map(s=>{
        const info=s.info,teacher=classTeachers?.[info.className]||"";
        const activeIds=allSubIds().filter(sid=>!isPassed(sid,info));
        const hwStats=activeIds.map(sid=>({sid,name:subName(sid),done:calcHw(s.subjects[sid],hwTypes),p:pct(calcHw(s.subjects[sid],hwTypes),hwTotal)}));
        const totalDone=hwStats.reduce((a,h)=>a+h.done,0),totalPoss=hwTotal*activeIds.length;
        const att=attSt(s);
        return (<div key={s.id} className="pp" style={{maxWidth:800,margin:"0 auto 40px",padding:"0 16px"}}>
          <div style={{background:C.navy,borderRadius:12,padding:"18px 24px",marginBottom:12,color:"#fff"}}>
            <div style={{fontSize:9,letterSpacing:3,color:C.accent,marginBottom:4}}>SHINJEON SQUARE · 신전스퀘어 · 학업 성취 결과서</div>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:8}}>
              <div><div style={{fontSize:18,fontWeight:900}}>{info.className} {info.name}</div>{teacher&&<div style={{fontSize:11,color:C.accent}}>👨‍🏫 {teacher}</div>}{info.goal&&<div style={{fontSize:11,color:"#8ab0d0"}}>🎯 {info.goal}</div>}</div>
              <div style={{textAlign:"right",fontSize:11,color:"#6880a0"}}><div>출력일 {new Date().toLocaleDateString("ko-KR")}</div><div>숙제 {pct(totalDone,totalPoss)}% · 출석 {att.pct}%</div></div>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10,marginBottom:10}}>
            <div style={{background:"#fff",borderRadius:10,padding:14,border:`1px solid ${C.border}`}}>
              <div style={{fontSize:12,fontWeight:800,color:C.navy,marginBottom:8}}>📚 숙제 이행률</div>
              {hwStats.map(h=><PBar key={h.sid} label={h.name} value={h.p} color={h.p>=80?C.success:h.p>=50?C.warn:C.danger}/>)}
              <div style={{marginTop:8,fontSize:11,color:C.textMid}}>{totalDone}/{totalPoss}문제 ({pct(totalDone,totalPoss)}%)</div>
            </div>
            <div style={{background:"#fff",borderRadius:10,padding:14,border:`1px solid ${C.border}`}}>
              <div style={{fontSize:12,fontWeight:800,color:C.navy,marginBottom:8}}>📅 출석</div>
              <PBar value={att.pct} color={att.pct>=80?C.success:att.pct>=60?C.warn:C.danger} h={10} label="출석률"/>
              <div style={{display:"flex",gap:10,marginTop:8,flexWrap:"wrap"}}>{[["출석",att.out,C.success],["결석",att.absent,C.danger],["지각",att.late,C.warn]].map(([l,n,col])=>(<span key={l} style={{fontSize:11,color:col,fontWeight:700}}>{l} {n}회</span>))}</div>
            </div>
          </div>
          {activeIds.some(sid=>s.subjects[sid]?.comment)&&<div style={{background:"#fff",borderRadius:10,padding:14,border:`1px solid ${C.border}`}}><div style={{fontSize:12,fontWeight:800,color:C.navy,marginBottom:6}}>✍️ 종합평가</div>{activeIds.map(sid=>{const c=s.subjects[sid]?.comment;if(!c)return null;return(<div key={sid} style={{marginBottom:4}}><span style={{fontSize:10,color:C.blue,fontWeight:700}}>{subName(sid)}: </span><span style={{fontSize:11,color:C.text}}>{c}</span></div>);})}</div>}
        </div>);
      })}
    </div>
  );
}

function ShareModal({studentId,studentName,onClose}) {
  return (<Overlay onClose={onClose} maxW={400}><div style={{padding:24}}><div style={{fontSize:16,fontWeight:800,color:C.navy,marginBottom:16}}>📤 결과서 공유 — {studentName}</div><div style={{background:C.bg,borderRadius:12,padding:16,marginBottom:16}}><div style={{fontSize:11,color:C.textLight,marginBottom:4}}>수강생 ID (길게 눌러 복사)</div><div style={{fontSize:14,fontWeight:900,color:C.navy,wordBreak:"break-all",userSelect:"all"}}>{studentId}</div></div><div style={{fontSize:12,color:C.textMid,marginBottom:16,lineHeight:1.8}}>받는 분은 앱 상단 입력칸에 ID 붙여넣기 → <strong>불러오기</strong></div><button onClick={onClose} style={{width:"100%",background:C.navy,color:"#fff",border:"none",borderRadius:10,padding:"12px",fontWeight:700,cursor:"pointer",fontSize:14}}>확인</button></div></Overlay>);
}

function ReportView({student,onBack,onShare,classTeachers,hwTypes,hwTotal}) {
  const info=student.info;
  const activeIds=allSubIds().filter(sid=>!isPassed(sid,info));
  const hwStats=activeIds.map(sid=>({sid,name:subName(sid),done:calcHw(student.subjects[sid],hwTypes),p:pct(calcHw(student.subjects[sid],hwTypes),hwTotal)}));
  const totalDone=hwStats.reduce((s,h)=>s+h.done,0),totalPoss=hwTotal*activeIds.length;
  const att=calcAttend(student.attend||{}),attP=pct(att.out+(att.early||0)+(att.makeup||0),Math.max(att.total,1));
  const teacher=classTeachers?.[info.className]||"";
  const barData=activeIds.map(sid=>{const sd=student.subjects[sid];return{name:subName(sid).replace("문제",""),"중간(계획)":GS[sd?.mid?.plan]||0,"중간(작도)":GS[sd?.mid?.work]||0,"기말(계획)":GS[sd?.final?.plan]||0,"기말(작도)":GS[sd?.final?.work]||0};});
  return (
    <div style={{maxWidth:920,margin:"0 auto",fontFamily:"'Noto Sans KR',sans-serif"}}>
      <style>{`@media print{.np{display:none!important}body{background:white!important}}`}</style>
      <div className="np" style={{display:"flex",gap:10,marginBottom:20,flexWrap:"wrap"}}>
        <button onClick={onBack} style={{background:C.card,border:`1px solid ${C.border}`,borderRadius:8,padding:"8px 18px",cursor:"pointer",fontWeight:600,color:C.navy,fontSize:13}}>← 입력 화면</button>
        <button onClick={onShare} style={{background:C.blue,color:"#fff",border:"none",borderRadius:8,padding:"8px 18px",fontWeight:700,cursor:"pointer",fontSize:13}}>🔗 공유</button>
        <button onClick={()=>window.print()} style={{background:C.navy,color:"#fff",border:"none",borderRadius:8,padding:"8px 18px",fontWeight:700,cursor:"pointer",fontSize:13}}>🖨️ 인쇄/PDF</button>
      </div>
      <div style={{background:C.navy,borderRadius:16,padding:"28px 36px",marginBottom:20,color:"#fff"}}>
        <div style={{fontSize:10,letterSpacing:4,color:C.accent,marginBottom:6,fontWeight:700}}>SHINJEON SQUARE · 신전스퀘어</div>
        <div style={{fontSize:26,fontWeight:900,color:C.accent}}>학업 성취 결과서</div>
        <div style={{marginTop:18,background:"#ffffff12",borderRadius:12,padding:"14px 20px",display:"inline-block"}}>
          <div style={{fontSize:20,fontWeight:900}}>{info.className} {info.name}</div>
          {teacher&&<div style={{fontSize:12,color:C.accent,marginTop:2}}>👨‍🏫 {teacher}</div>}
          {info.goal&&<div style={{fontSize:12,color:"#8ab0d0",marginTop:2}}>🎯 {info.goal}</div>}
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>{info.isPreArch&&<Bdg color={C.accent} bg={C.accent+"30"}>예비건축사</Bdg>}{(info.passedSessions||[]).map(sid=>{const n=SESSIONS.find(s=>s.id===sid)?.label||sid;return<Bdg key={sid} color={C.passed} bg={C.passed+"30"}>{n} 합격</Bdg>;})}</div>
        </div>
        <div style={{marginTop:8,fontSize:12,color:"#6880a0"}}>출력일: {new Date().toLocaleDateString("ko-KR")}</div>
      </div>
      <div style={{background:C.card,borderRadius:16,padding:28,marginBottom:20,border:`1px solid ${C.border}`}}>
        <SecT>📚 숙제 이행률</SecT>
        <div style={{display:"flex",flexWrap:"wrap",gap:24,alignItems:"center",marginBottom:16}}><Donut value={totalDone} total={totalPoss} color={C.blue} size={130} label="전체 달성률"/><div style={{flex:1,minWidth:180,display:"flex",flexDirection:"column",gap:10}}>{hwStats.map(h=><PBar key={h.sid} label={h.name} value={h.p} color={h.p>=80?C.success:h.p>=50?C.warn:C.danger}/>)}</div></div>
        <div style={{background:C.bg,borderRadius:10,padding:"10px 16px",fontSize:13,color:C.textMid}}>전체 <strong>{totalPoss}</strong>문제 중 <strong style={{color:C.blue}}>{totalDone}문제</strong> 완료 ({pct(totalDone,totalPoss)}%)</div>
      </div>
      <div style={{background:C.card,borderRadius:16,padding:28,marginBottom:20,border:`1px solid ${C.border}`}}>
        <SecT>📅 출석</SecT>
        <div style={{display:"flex",alignItems:"center",gap:28,flexWrap:"wrap"}}><Donut value={att.out} total={Math.max(att.total,1)} color={attP>=80?C.success:C.warn} size={130} label="출석률"/><div style={{flex:1,minWidth:180}}><PBar value={attP} color={attP>=80?C.success:attP>=70?C.warn:C.danger} h={12} label="출석률"/><div style={{display:"flex",gap:16,marginTop:14,flexWrap:"wrap"}}>{[["출석",att.out,C.success],["결석",att.absent,C.danger],["지각",att.late,C.warn]].map(([l,n,col])=>(<div key={l} style={{background:col+"12",borderRadius:8,padding:"8px 16px",textAlign:"center"}}><div style={{fontSize:18,fontWeight:900,color:col}}>{n}</div><div style={{fontSize:11,color:col}}>{l}</div></div>))}</div></div></div>
      </div>
      {barData.length>0&&<div style={{background:C.card,borderRadius:16,padding:28,marginBottom:20,border:`1px solid ${C.border}`}}><SecT>📊 시험 성적</SecT><ResponsiveContainer width="100%" height={240}><BarChart data={barData} margin={{top:10,right:10,left:-10,bottom:0}}><CartesianGrid strokeDasharray="3 3" stroke={C.border}/><XAxis dataKey="name" tick={{fontSize:11,fill:C.textMid}}/><YAxis domain={[0,5]} tickFormatter={v=>["","F","D","C","B","A"][v]||""} tick={{fontSize:11}}/><Tooltip formatter={(v,n)=>[["","F","D","C","B","A"][v]||"-",n]}/><Legend wrapperStyle={{fontSize:11}}/><Bar dataKey="중간(계획)" fill={C.navyMid} radius={[4,4,0,0]}/><Bar dataKey="중간(작도)" fill={C.blue} radius={[4,4,0,0]}/><Bar dataKey="기말(계획)" fill={C.accent} radius={[4,4,0,0]}/><Bar dataKey="기말(작도)" fill={C.success} radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div>}
      {activeIds.some(sid=>student.subjects[sid]?.comment)&&<div style={{background:C.card,borderRadius:16,padding:28,marginBottom:20,border:`1px solid ${C.border}`}}><SecT>✍️ 종합평가</SecT>{activeIds.map(sid=>{const c=student.subjects[sid]?.comment;if(!c)return null;return(<div key={sid} style={{marginBottom:14}}><div style={{fontSize:13,fontWeight:700,color:C.blue,marginBottom:6}}>{subName(sid)}</div><div style={{background:C.bg,borderRadius:10,padding:14,fontSize:14,color:C.text,lineHeight:1.7,whiteSpace:"pre-wrap"}}>{c}</div></div>);})}</div>}
      {(student.counseling||[]).length>0&&<div style={{background:C.card,borderRadius:16,padding:28,marginBottom:20,border:`1px solid ${C.border}`}}><SecT>💬 상담 기록 요약</SecT>{[...student.counseling].sort((a,b)=>b.date.localeCompare(a.date)).map(r=>{const hl=toArr(r.hardest),el=toArr(r.easiest);return(<div key={r.id} style={{marginBottom:10,background:C.bg,borderRadius:10,padding:12,display:"flex",flexWrap:"wrap",gap:8,alignItems:"center"}}><span style={{background:C.navy,color:C.accent,borderRadius:5,padding:"1px 8px",fontSize:11,fontWeight:800}}>{r.session}</span><span style={{fontSize:12,color:C.textMid}}>{r.date}</span>{hl.length>0&&<span style={{fontSize:11,color:C.danger}}>😓 {hl.join(", ")}</span>}{el.length>0&&<span style={{fontSize:11,color:C.success}}>😊 {el.join(", ")}</span>}{r.notes&&<div style={{width:"100%",fontSize:12,color:C.text}}>{r.notes.slice(0,80)}{r.notes.length>80&&"…"}</div>}</div>);})}</div>}
    </div>
  );
}

export default function App() {
  const [isLoggedIn,setIsLoggedIn]=useState(false);
  const [isReadOnly,setIsReadOnly]=useState(false);
  const [storedPw,setStoredPw]=useState(DEFAULT_PW);
  const [students,setStudents]=useState([]);
  const [loadStatus,setLoadStatus]=useState("loading");
  const [saveStatus,setSaveStatus]=useState("idle");
  const [view,setView]=useState("dashboard");
  const [selectedId,setSelectedId]=useState(null);
  const [detailTab,setDetailTab]=useState("study");
  const [activeSess,setActiveSess]=useState(SESSIONS[0].id);
  const [activeSub,setActiveSub]=useState(SESSIONS[0].subs[0].id);
  const [showInfo,setShowInfo]=useState(false);
  const [showSettings,setShowSettings]=useState(false);
  const [showBatchPrint,setShowBatchPrint]=useState(false);
  const [shareModal,setShareModal]=useState(null);
  const [classFilter,setClassFilter]=useState("전체");
  const [teacherFilter,setTeacherFilter]=useState("전체");
  const [searchQuery,setSearchQuery]=useState("");
  const [sortMode,setSortMode]=useState("반 순서");
  const [selectMode,setSelectMode]=useState(false);
  const [selectedIds,setSelectedIds]=useState([]);
  const [showBulkMove,setShowBulkMove]=useState(false);
  const [bulkMoveCls,setBulkMoveCls]=useState("");
  const [showStats,setShowStats]=useState(false);
  const [showClassAttend,setShowClassAttend]=useState(false);
  const [hwViewMode,setHwViewMode]=useState('subject');
  const [prevFilter,setPrevFilter]=useState({cls:'전체',teacher:'전체'});
  const [bulkLoading,setBulkLoading]=useState(false);
  const [importId,setImportId]=useState("");
  const [customClasses,setCustomClasses]=useState([]);
  const [classTeachers,setClassTeachers]=useState(DEFAULT_TEACHERS_MAP);
  const [teacherNames,setTeacherNames]=useState(DEFAULT_TEACHER_LIST);
  const [classSchedules,setClassSchedules]=useState({});
  const [hwTypes,setHwTypes]=useState(HW_DEFAULT);
  const saveTimers=useRef({});

  useEffect(()=>{
    setCustomClasses(lsGet("sj_custom_classes",[]));
    const t=lsGet("sj_class_teachers",null);if(t)setClassTeachers({...DEFAULT_TEACHERS_MAP,...t});
    const tn=lsGet("sj_teacher_names",null);if(tn)setTeacherNames(tn);
    const cs=lsGet("sj_class_schedules",null);if(cs)setClassSchedules(cs);
    const hw=lsGet("sj_hw_types",null);if(hw)setHwTypes(hw);
    const p=lsGet("sj_pw",null);if(p)setStoredPw(p);
    (async()=>{
      try{const v=await sbGetCfg("teacher_password");if(v){setStoredPw(v);lsSet("sj_pw",v);}}catch{}
      try{const v=await sbGetCfg("sj_class_schedules");if(v){const p=JSON.parse(v);setClassSchedules(p);lsSet("sj_class_schedules",p);}}catch{}
      try{const v=await sbGetCfg("sj_hw_types");if(v){const p=JSON.parse(v);setHwTypes(p);lsSet("sj_hw_types",p);}}catch{}
      try{const v=await sbGetCfg("sj_class_teachers");if(v){const p=JSON.parse(v);setClassTeachers(p);lsSet("sj_class_teachers",p);}}catch{}
      try{const v=await sbGetCfg("sj_teacher_names");if(v){const p=JSON.parse(v);setTeacherNames(p);lsSet("sj_teacher_names",p);}}catch{}
      try{const v=await sbGetCfg("sj_custom_classes");if(v){const p=JSON.parse(v);setCustomClasses(p);lsSet("sj_custom_classes",p);}}catch{}
    })();
  },[]);
  useEffect(()=>{DASH.onAuth=()=>{window.alert("로그인이 만료됐어요. 다시 로그인해주세요.");setIsLoggedIn(false);setIsReadOnly(false);};},[]);
  useEffect(()=>{if(!isLoggedIn){DASH.token=null;setStudents([]);return;}(async()=>{try{const rows=await sbAll();setStudents(rows.map(r=>({...r.data,id:r.id})));setLoadStatus("ok");}catch{setLoadStatus("error");}})();},[isLoggedIn]);

  const hwTotal=useMemo(()=>hwTypes.reduce((s,t)=>s+t.count,0),[hwTypes]);
  const student=students.find(s=>s.id===selectedId);
  const allClasses=useMemo(()=>[...new Set([...students.map(s=>s.info.className),...customClasses,...CLASSES_AZ,INDIVIDUAL_CLASS])].filter(Boolean).sort((a,b)=>a.localeCompare(b,"ko")),[students,customClasses]);
  const teacherListAll=useMemo(()=>{const t=new Set(["전체"]);students.forEach(s=>{const v=classTeachers[s.info.className];if(v)t.add(v);});return[...t];},[students,classTeachers]);

  const getSchedule=s=>{
    if(!s)return null;
    if(s.info.className===INDIVIDUAL_CLASS){const cs=s.info.classSchedule;return(cs&&cs.startDate)?cs:null;}
    return classSchedules[s.info.className]||null;
  };

  const filteredStudents=useMemo(()=>{
    let list=students.filter(s=>teacherFilter==="전체"||classTeachers[s.info.className]===teacherFilter).filter(s=>classFilter==="전체"||s.info.className===classFilter).filter(s=>!searchQuery||s.info.name.includes(searchQuery));
    if(sortMode==="달성률 높은순")list.sort((a,b)=>hwSummary(b,hwTypes)-hwSummary(a,hwTypes));
    else if(sortMode==="달성률 낮은순")list.sort((a,b)=>hwSummary(a,hwTypes)-hwSummary(b,hwTypes));
    else if(sortMode==="이름순")list.sort((a,b)=>a.info.name.localeCompare(b.info.name,"ko"));
    else if(sortMode==="상담 많은순")list.sort((a,b)=>(b.counseling||[]).length-(a.counseling||[]).length);
    else list.sort((a,b)=>a.info.className.localeCompare(b.info.className,"ko")||a.info.name.localeCompare(b.info.name,"ko"));
    return list;
  },[students,teacherFilter,classTeachers,classFilter,searchQuery,sortMode,hwTypes]);

  const saveStudent=s=>{if(saveTimers.current[s.id])clearTimeout(saveTimers.current[s.id]);setSaveStatus("saving");saveTimers.current[s.id]=setTimeout(async()=>{try{await sbSave(s.id,s);setSaveStatus("saved");setTimeout(()=>setSaveStatus("idle"),2000);}catch{setSaveStatus("error");}},800);};
  const updSt=(id,fn)=>setStudents(prev=>prev.map(s=>{if(s.id!==id)return s;const ns=fn(s);saveStudent(ns);return ns;}));
  const updSub=(subId,fn)=>updSt(selectedId,s=>({...s,subjects:{...s.subjects,[subId]:fn(s.subjects[subId]||makeSubData())}}));
  const toggleHw=(subId,typeId,idx)=>updSub(subId,sd=>({...sd,hw:{...sd.hw,[typeId]:{...sd.hw?.[typeId],[idx]:!sd.hw?.[typeId]?.[idx]}}}));
  const toggleHwAll=(subId,typeId,checked)=>{const type=hwTypes.find(t=>t.id===typeId);if(!type)return;updSub(subId,sd=>({...sd,hw:{...sd.hw,[typeId]:Object.fromEntries(Array.from({length:type.count},(_,i)=>[i,checked]))}}));};

  const saveSchedules=s=>{setClassSchedules(s);lsSet("sj_class_schedules",s);sbSetCfg("sj_class_schedules",JSON.stringify(s)).catch(()=>{});};
  const saveHwTypes=h=>{setHwTypes(h);lsSet("sj_hw_types",h);sbSetCfg("sj_hw_types",JSON.stringify(h)).catch(()=>{});};

  const addStudent=async()=>{const id=uid();const ns=makeStudent(id);setStudents(p=>[...p,ns]);try{await sbSave(id,ns);}catch{}setSelectedId(id);setView("detail");setShowInfo(true);setDetailTab("study");};
  const delStudent=async id=>{setStudents(p=>p.filter(s=>s.id!==id));try{await sbRemove(id);}catch{}if(selectedId===id){setSelectedId(null);setView("dashboard");}};
  const bulkImport=()=>{const ex=students.map(s=>s.info.name);const toAdd=SEED.filter(s=>!ex.includes(s.n));if(!toAdd.length)return;const added=toAdd.map(seed=>{const id=uid();const ns=makeStudent(id,seed.n);ns.info.className=seed.c;ns.info.passedSessions=seed.p;return ns;});setStudents(p=>[...p,...added]);setBulkLoading(true);(async()=>{for(const ns of added){try{await sbSave(ns.id,ns);}catch{}await new Promise(r=>setTimeout(r,40));}setBulkLoading(false);setSaveStatus("saved");setTimeout(()=>setSaveStatus("idle"),3000);})();};
  const importById=async()=>{const id=importId.trim();if(!id)return;try{const row=await sbView(id);if(!row)return;const s={...row.data,id:row.id};setStudents(p=>{const ex=p.find(x=>x.id===s.id);return ex?p.map(x=>x.id===s.id?s:x):[...p,s];});setSelectedId(s.id);setView("report");setImportId("");}catch{}};
  const doBulkMove=()=>{if(!bulkMoveCls)return;const upd=students.map(s=>selectedIds.includes(s.id)?{...s,info:{...s.info,className:bulkMoveCls}}:s);setStudents(upd);selectedIds.forEach(id=>{const s=upd.find(x=>x.id===id);if(s)saveStudent(s);});setSelectedIds([]);setSelectMode(false);setShowBulkMove(false);setBulkMoveCls("");};

  const visibleSess=student?SESSIONS.filter(s=>!s.subs.every(sub=>isPassed(sub.id,student.info))):SESSIONS;
  const curSubData=student?.subjects?.[activeSub]||makeSubData();
  const hwDone=calcHw(curSubData,hwTypes);

  if(!isLoggedIn)return<LoginScreen onLogin={mode=>{setIsLoggedIn(true);setIsReadOnly(mode==="readonly");}} storedPw={storedPw}/>;
  if(showBatchPrint)return<BatchPrintView students={students} classTeachers={classTeachers} hwTypes={hwTypes} hwTotal={hwTotal} onClose={()=>setShowBatchPrint(false)}/>;
  if(view==="report"&&student)return(<div style={{minHeight:"100vh",background:C.bg,padding:"24px 16px",fontFamily:"'Noto Sans KR',sans-serif"}}>{shareModal&&<ShareModal studentId={shareModal.id} studentName={shareModal.name} onClose={()=>setShareModal(null)}/>}<ReportView student={student} classTeachers={classTeachers} hwTypes={hwTypes} hwTotal={hwTotal} onBack={()=>setView("detail")} onShare={()=>setShareModal({id:student.id,name:student.info.name})}/></div>);
  if(loadStatus==="loading")return(<div style={{minHeight:"100vh",background:C.bg,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16,fontFamily:"'Noto Sans KR',sans-serif"}}><style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style><div style={{width:40,height:40,borderRadius:"50%",border:`4px solid ${C.border}`,borderTopColor:C.blue,animation:"spin 1s linear infinite"}}/><div style={{color:C.textMid,fontSize:14}}>데이터 불러오는 중…</div></div>);

  return (
    <div style={{minHeight:"100vh",background:C.bg,fontFamily:"'Noto Sans KR',sans-serif"}}>
      {showSettings&&!isReadOnly&&<SettingsModal students={students} setStudents={setStudents} storedPw={storedPw} onPwChange={pw=>{setStoredPw(pw);lsSet("sj_pw",pw);}} customClasses={customClasses} setCustomClasses={setCustomClasses} classTeachers={classTeachers} setClassTeachers={t=>{setClassTeachers(t);lsSet("sj_class_teachers",t);sbSetCfg("sj_class_teachers",JSON.stringify(t)).catch(()=>{});}} teacherNames={teacherNames} setTeacherNames={t=>{setTeacherNames(t);lsSet("sj_teacher_names",t);sbSetCfg("sj_teacher_names",JSON.stringify(t)).catch(()=>{});}} classSchedules={classSchedules} onScheduleSave={saveSchedules} hwTypes={hwTypes} onHwSave={saveHwTypes} allCls={allClasses} onClose={()=>setShowSettings(false)}/>}
      {shareModal&&<ShareModal studentId={shareModal.id} studentName={shareModal.name} onClose={()=>setShareModal(null)}/>}
      {showBulkMove&&(<Overlay onClose={()=>setShowBulkMove(false)} maxW={400}><div style={{padding:24}}><div style={{fontSize:16,fontWeight:800,color:C.navy,marginBottom:12}}>📦 반 이동 — {selectedIds.length}명</div><div style={{background:C.bg,borderRadius:10,padding:10,marginBottom:14,maxHeight:120,overflowY:"auto"}}>{students.filter(s=>selectedIds.includes(s.id)).map(s=><div key={s.id} style={{fontSize:12,color:C.text,padding:"2px 0"}}><span style={{color:C.textLight,marginRight:6}}>{s.info.className}</span>{s.info.name}</div>)}</div><select value={bulkMoveCls} onChange={e=>setBulkMoveCls(e.target.value)} style={{width:"100%",padding:"11px 14px",borderRadius:10,border:`1.5px solid ${C.border}`,fontSize:14,outline:"none",marginBottom:14}}><option value="">반 선택</option>{allClasses.map(c=><option key={c} value={c}>{c}</option>)}</select><div style={{display:"flex",gap:10}}><button onClick={doBulkMove} disabled={!bulkMoveCls} style={{flex:1,background:bulkMoveCls?C.navy:C.border,color:"#fff",border:"none",borderRadius:11,padding:13,fontWeight:800,cursor:bulkMoveCls?"pointer":"not-allowed",fontSize:14}}>이동</button><button onClick={()=>setShowBulkMove(false)} style={{background:C.bg,border:`1px solid ${C.border}`,borderRadius:11,padding:"13px 18px",cursor:"pointer",color:C.textMid,fontSize:13}}>취소</button></div></div></Overlay>)}

      <header style={{background:C.navy,padding:"10px 16px",position:"sticky",top:0,zIndex:100,borderBottom:`2px solid ${C.accent}40`}}>
        <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
          <button onClick={()=>{setView("dashboard");setSelectMode(false);setSelectedIds([]);}} style={{display:"flex",alignItems:"center",gap:8,background:"none",border:"none",cursor:"pointer",padding:0}}>
            <div style={{width:28,height:28,borderRadius:7,background:C.accent,display:"flex",alignItems:"center",justifyContent:"center",fontSize:15}}>🏛</div>
            <div><div style={{color:"#fff",fontWeight:900,fontSize:14,lineHeight:1.1}}>신전스퀘어</div><div style={{color:C.accent,fontSize:8,letterSpacing:1}}>성취도 관리</div></div>
          </button>
          <div style={{flex:1}}/>
          <div style={{fontSize:11,fontWeight:600,color:saveStatus==="saved"?C.success:saveStatus==="saving"?"#7ab0e8":saveStatus==="error"?C.danger:"transparent",whiteSpace:"nowrap"}}>{saveStatus==="saved"?"✓ 저장됨":saveStatus==="saving"?"저장 중…":saveStatus==="error"?"⚠️ 오류":""}</div>
          {!isReadOnly&&<><button onClick={()=>setShowBatchPrint(true)} title="일괄 출력" style={{background:"transparent",border:`1px solid #344060`,borderRadius:8,padding:"5px 10px",color:"#a0b0cc",cursor:"pointer",fontSize:12}}>🖨️</button><button onClick={()=>setShowSettings(true)} style={{background:"transparent",border:`1px solid #344060`,borderRadius:8,padding:"5px 10px",color:"#a0b0cc",cursor:"pointer",fontSize:12}}>⚙️</button></>}
          {isReadOnly&&<Bdg color={C.warn}>읽기 전용</Bdg>}
          <button onClick={()=>{setIsLoggedIn(false);setIsReadOnly(false);}} style={{background:"transparent",border:`1px solid #344060`,borderRadius:8,padding:"5px 10px",color:"#a0b0cc",cursor:"pointer",fontSize:11}}>{isReadOnly?"로그인":"로그아웃"}</button>
          {view==="detail"&&student&&<button onClick={()=>setView("report")} style={{background:C.accent,border:"none",borderRadius:8,padding:"6px 14px",color:C.navy,cursor:"pointer",fontSize:12,fontWeight:800}}>결과서 📄</button>}
        </div>
        <div style={{display:"flex",gap:8}}>
          <input value={importId} onChange={e=>setImportId(e.target.value)} onKeyDown={e=>e.key==="Enter"&&importById()} placeholder="📥 공유받은 수강생 ID 붙여넣기..." style={{flex:1,padding:"7px 12px",borderRadius:8,border:`1px solid #344060`,fontSize:12,outline:"none",background:"#1a2a45",color:"#fff"}}/>
          <button onClick={importById} style={{background:C.blue,color:"#fff",border:"none",borderRadius:8,padding:"7px 14px",fontWeight:700,cursor:"pointer",fontSize:12,whiteSpace:"nowrap"}}>불러오기</button>
        </div>
      </header>
      {!isReadOnly&&<div style={{background:C.success,padding:"5px 16px",textAlign:"center",fontSize:11,fontWeight:700,color:"#fff"}}>✏️ 선생님 편집 모드</div>}
      {isReadOnly&&<div style={{background:C.warn,padding:"5px 16px",textAlign:"center",fontSize:11,fontWeight:700,color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",gap:10}}>👁 결과서 보기 전용<button onClick={()=>setIsLoggedIn(false)} style={{background:"#ffffff33",border:"none",borderRadius:5,padding:"1px 8px",color:"#fff",cursor:"pointer",fontSize:10,fontWeight:700}}>선생님 로그인</button></div>}

      <main style={{maxWidth:1100,margin:"0 auto",padding:"20px 16px"}}>
        {view==="dashboard"&&(
          <div>
            <CountDown/>
            <div style={{marginBottom:14}}><div style={{fontSize:22,fontWeight:900,color:C.navy}}>수강생 관리</div><div style={{fontSize:13,color:C.textMid,marginTop:2}}>총 {students.length}명</div></div>
            {loadStatus==="error"&&<div style={{background:"#FEF2F2",border:`1px solid ${C.danger}`,borderRadius:10,padding:"12px 16px",marginBottom:14,fontSize:13,color:C.danger}}>⚠️ DB 연결 오류</div>}
            {showClassAttend&&(
              <div style={{background:C.card,borderRadius:14,padding:24,border:`1.5px solid ${C.blue}44`,marginBottom:16}}>
                <div style={{fontSize:15,fontWeight:800,color:C.navy,marginBottom:14}}>📋 반별 출석 체크</div>
                <ClassAttendView
                  students={students}
                  classSchedules={classSchedules}
                  onAttendChange={(studentId,newAttend)=>updSt(studentId,s=>({...s,attend:newAttend}))}
                />
              </div>
            )}
            <div style={{display:"flex",gap:8,marginBottom:14,flexWrap:"wrap",alignItems:"center"}}>
              <button onClick={()=>setShowStats(p=>!p)} style={{background:showStats?C.navy:C.card,border:`1.5px solid ${C.border}`,borderRadius:9,padding:"8px 14px",fontWeight:700,cursor:"pointer",fontSize:12,color:showStats?"#fff":C.textMid}}>{showStats?"✕ 통계":"📊 통계"}</button>
              <button onClick={()=>setShowClassAttend(p=>!p)} style={{background:showClassAttend?C.blue:C.card,border:`1.5px solid ${showClassAttend?C.blue:C.border}`,borderRadius:9,padding:"8px 14px",fontWeight:700,cursor:"pointer",fontSize:12,color:showClassAttend?"#fff":C.textMid}}>{showClassAttend?"✕ 출석 닫기":"📋 반별 출석체크"}</button>
              {!isReadOnly&&<>
                <button onClick={()=>{setSelectMode(p=>{if(p)setSelectedIds([]);return!p;});}} style={{background:selectMode?C.accent:C.card,border:`1.5px solid ${selectMode?C.accent:C.border}`,borderRadius:9,padding:"8px 14px",fontWeight:700,cursor:"pointer",fontSize:12,color:selectMode?C.navy:C.textMid}}>{selectMode?"✕ 선택 취소":"☑️ 선택"}</button>
                {selectMode&&selectedIds.length>0&&<><button onClick={()=>setShowBulkMove(true)} style={{background:C.blue,color:"#fff",border:"none",borderRadius:9,padding:"8px 14px",fontWeight:700,cursor:"pointer",fontSize:12}}>{selectedIds.length}명 반 이동</button><button onClick={()=>{selectedIds.forEach(id=>delStudent(id));setSelectedIds([]);setSelectMode(false);}} style={{background:C.danger,color:"#fff",border:"none",borderRadius:9,padding:"8px 14px",fontWeight:700,cursor:"pointer",fontSize:12}}>삭제</button></>}
                {selectMode&&<button onClick={()=>setSelectedIds(filteredStudents.map(s=>s.id))} style={{background:C.card,border:`1.5px solid ${C.border}`,borderRadius:9,padding:"8px 12px",fontWeight:600,cursor:"pointer",fontSize:12,color:C.textMid}}>전체 선택</button>}
                <button onClick={addStudent} style={{background:C.blue,color:"#fff",border:"none",borderRadius:9,padding:"8px 14px",fontWeight:700,cursor:"pointer",fontSize:12}}>+ 추가</button>
                <button onClick={bulkImport} disabled={bulkLoading} style={{background:bulkLoading?C.textLight:C.success,color:"#fff",border:"none",borderRadius:9,padding:"8px 14px",fontWeight:700,cursor:bulkLoading?"not-allowed":"pointer",fontSize:12}}>{bulkLoading?"등록 중…":"📋 일괄 등록"}</button>
              </>}
            </div>
            {showStats&&students.length>0&&(()=>{
              const clsG={};students.forEach(s=>{const c=s.info.className;if(!clsG[c])clsG[c]=[];clsG[c].push(s);});
              const data=Object.entries(clsG).map(([cls,ss])=>({name:cls.length>5?cls.slice(0,5):cls,숙제:Math.round(ss.reduce((sum,s)=>sum+hwSummary(s,hwTypes),0)/ss.length),출석:Math.round(ss.reduce((sum,s)=>{const a=calcAttend(s.attend||{});return sum+pct(a.out,Math.max(a.total,1));},0)/ss.length)})).sort((a,b)=>a.name.localeCompare(b.name,"ko"));
              return(<div style={{background:C.card,borderRadius:14,padding:20,border:`1px solid ${C.border}`,marginBottom:14}}><div style={{fontSize:13,fontWeight:800,color:C.navy,marginBottom:10}}>반별 숙제/출석률</div><ResponsiveContainer width="100%" height={200}><BarChart data={data} margin={{top:5,right:10,left:-15,bottom:32}}><CartesianGrid strokeDasharray="3 3" stroke={C.border}/><XAxis dataKey="name" tick={{fontSize:10,fill:C.textMid}} angle={-30} textAnchor="end" interval={0}/><YAxis domain={[0,100]} tick={{fontSize:10}} tickFormatter={v=>v+"%"}/><Tooltip formatter={v=>v+"%"}/><Legend wrapperStyle={{fontSize:11}}/><Bar dataKey="숙제" fill={C.blue} radius={[3,3,0,0]}/><Bar dataKey="출석" fill={C.success} radius={[3,3,0,0]}/></BarChart></ResponsiveContainer></div>);
            })()}
            {teacherListAll.length>1&&<div style={{marginBottom:12}}><div style={{fontSize:11,fontWeight:700,color:C.textMid,marginBottom:5}}>👨‍🏫 담당 건축사</div><div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{teacherListAll.map(t=>(<button key={t} onClick={()=>{setTeacherFilter(t);setClassFilter("전체");}} style={{padding:"5px 11px",borderRadius:18,border:`1.5px solid ${teacherFilter===t?C.accent:C.border}`,background:teacherFilter===t?C.accent:C.card,color:teacherFilter===t?C.navy:C.textMid,fontWeight:teacherFilter===t?800:400,cursor:"pointer",fontSize:11}}>{t}{t!=="전체"&&<span style={{fontSize:9,opacity:.7,marginLeft:3}}>{students.filter(s=>classTeachers[s.info.className]===t).length}명</span>}</button>))}</div></div>}
            <div style={{display:"flex",gap:8,marginBottom:10,flexWrap:"wrap",alignItems:"center"}}>
              <input value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} placeholder="🔍 이름 검색..." style={{padding:"7px 12px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:13,outline:"none",minWidth:120}}/>
              <select value={sortMode} onChange={e=>setSortMode(e.target.value)} style={{padding:"7px 10px",borderRadius:9,border:`1.5px solid ${C.border}`,fontSize:12,outline:"none",color:C.textMid,cursor:"pointer"}}>
                {["반 순서","달성률 높은순","달성률 낮은순","이름순","상담 많은순"].map(o=><option key={o}>{o}</option>)}
              </select>
            </div>
            <div style={{display:"flex",gap:5,flexWrap:"wrap",marginBottom:14}}>
              {["전체",...[...new Set(students.map(s=>s.info.className).filter(c=>c!==INDIVIDUAL_CLASS))].sort((a,b)=>a.localeCompare(b,"ko"))].map(cls=>{const cnt=cls==="전체"?students.filter(s=>s.info.className!==INDIVIDUAL_CLASS).length:students.filter(s=>s.info.className===cls).length;return(<button key={cls} onClick={()=>setClassFilter(cls)} style={{padding:"5px 10px",borderRadius:7,border:`1.5px solid ${classFilter===cls?C.blue:C.border}`,background:classFilter===cls?C.blue:C.card,color:classFilter===cls?"#fff":C.textMid,fontWeight:classFilter===cls?700:400,cursor:"pointer",fontSize:11,display:"flex",alignItems:"center",gap:3}}>{cls}<span style={{background:classFilter===cls?"#ffffff33":C.border,borderRadius:99,padding:"0 5px",fontSize:10,fontWeight:700}}>{cnt}</span></button>);})}
              {students.some(s=>s.info.className===INDIVIDUAL_CLASS)&&<button onClick={()=>setClassFilter(INDIVIDUAL_CLASS)} style={{padding:"5px 10px",borderRadius:7,border:`1.5px solid ${classFilter===INDIVIDUAL_CLASS?C.accent:C.border}`,background:classFilter===INDIVIDUAL_CLASS?C.accent:C.card,color:classFilter===INDIVIDUAL_CLASS?C.navy:C.textMid,fontWeight:classFilter===INDIVIDUAL_CLASS?800:400,cursor:"pointer",fontSize:11,display:"flex",alignItems:"center",gap:3}}>👤 개인과외<span style={{background:classFilter===INDIVIDUAL_CLASS?"#00000022":C.border,borderRadius:99,padding:"0 5px",fontSize:10,fontWeight:700}}>{students.filter(s=>s.info.className===INDIVIDUAL_CLASS).length}</span></button>}
            </div>
            {students.length===0&&loadStatus==="ok"&&<div style={{textAlign:"center",padding:"60px 0",color:C.textLight}}><div style={{fontSize:48,marginBottom:12}}>👥</div><div style={{fontSize:18,fontWeight:700,color:C.navy}}>수강생이 없어요</div><div style={{fontSize:13,marginTop:8,color:C.textMid}}>📋 일괄 등록 버튼을 눌러주세요</div></div>}
            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(230px,1fr))",gap:14}}>
              {filteredStudents.map(s=>{
                const overall=hwSummary(s,hwTypes),teacher=classTeachers[s.info.className],isWarn=overall<20,isSel=selectedIds.includes(s.id);
                return (<div key={s.id} style={{background:C.card,border:`2px solid ${isSel?C.accent:isWarn?C.danger+"55":C.border}`,borderRadius:14,padding:18,position:"relative",cursor:"pointer",transition:"all .2s",boxShadow:isSel?`0 0 0 3px ${C.accent}44`:""}}
                  onMouseEnter={e=>{if(!isSel)e.currentTarget.style.borderColor=C.blue;}}
                  onMouseLeave={e=>{if(!isSel)e.currentTarget.style.borderColor=isWarn?C.danger+"55":C.border;}}
                  onClick={()=>{if(selectMode){setSelectedIds(p=>p.includes(s.id)?p.filter(x=>x!==s.id):[...p,s.id]);return;}setPrevFilter({cls:classFilter,teacher:teacherFilter});setSelectedId(s.id);setView(isReadOnly?"report":"detail");setShowInfo(!isReadOnly);setDetailTab("study");const fv=SESSIONS.find(sess=>!sess.subs.every(sub=>isPassed(sub.id,s.info)));if(fv){setActiveSess(fv.id);setActiveSub(fv.subs[0].id);}}}>
                  {selectMode&&<div style={{position:"absolute",top:12,left:12,width:20,height:20,borderRadius:5,border:`2px solid ${isSel?C.accent:C.border}`,background:isSel?C.accent:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:12,color:"#fff",fontWeight:900}}>{isSel&&"✓"}</div>}
                  {!isReadOnly&&!selectMode&&<button onClick={e=>{e.stopPropagation();delStudent(s.id);}} style={{position:"absolute",top:10,right:10,background:"none",border:"none",cursor:"pointer",fontSize:16,color:C.textLight}}>×</button>}
                  <div style={{display:"flex",alignItems:"center",gap:12,marginBottom:10,paddingLeft:selectMode?26:0}}>
                    <div style={{width:38,height:38,borderRadius:10,background:C.navy,display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,flexShrink:0}}>👤</div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontWeight:800,fontSize:14,color:C.text,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}><span style={{background:C.navy,color:C.accent,borderRadius:4,padding:"1px 5px",fontSize:9,fontWeight:700,marginRight:5}}>{s.info.className}</span>{s.info.name}</div>
                      {teacher&&<div style={{fontSize:10,color:C.textLight,marginTop:1}}>👨‍🏫 {teacher}</div>}
                      {s.info.quickMemo&&<div style={{fontSize:10,color:C.warn,marginTop:1,fontWeight:600,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>📌 {s.info.quickMemo}</div>}
                    </div>
                  </div>
                  <PBar value={overall} h={6} color={overall>=80?C.success:overall>=50?C.warn:C.danger}/>
                  <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginTop:5}}>
                    <div style={{fontSize:12,fontWeight:700,color:overall>=80?C.success:overall<20?C.danger:C.blue}}>{overall}%</div>
                    {(s.counseling||[]).length>0&&<span style={{fontSize:10,color:C.accent,fontWeight:700}}>💬{(s.counseling||[]).length}</span>}
                  </div>
                </div>);
              })}
            </div>
          </div>
        )}

        {view==="detail"&&student&&(
          <div>
            <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:12,flexWrap:"wrap"}}>
              <button onClick={()=>{setView("dashboard");setClassFilter("전체");setTeacherFilter("전체");}} style={{background:"none",border:"none",color:C.textLight,cursor:"pointer",fontSize:12,padding:"2px 4px",borderRadius:5}}>🏠 대시보드</button>
              <span style={{color:C.border}}>›</span>
              {prevFilter.teacher!=="전체"&&<><button onClick={()=>{setView("dashboard");setTeacherFilter(prevFilter.teacher);setClassFilter("전체");}} style={{background:"none",border:"none",color:C.blue,cursor:"pointer",fontSize:12,padding:"2px 6px",borderRadius:5,fontWeight:600}}>👨‍🏫 {prevFilter.teacher}</button><span style={{color:C.border}}>›</span></>}
              <button onClick={()=>{setView("dashboard");setClassFilter(prevFilter.cls);setTeacherFilter(prevFilter.teacher);}} style={{background:C.blue+"14",border:`1px solid ${C.blue}44`,color:C.blue,cursor:"pointer",fontSize:12,padding:"2px 8px",borderRadius:6,fontWeight:700}}>{prevFilter.cls}</button>
              <span style={{color:C.border}}>›</span>
              <span style={{fontSize:12,fontWeight:800,color:C.navy,padding:"2px 4px"}}>{student.info.name}</span>
            </div>

            <div style={{display:"flex",alignItems:"center",gap:14,marginBottom:18,flexWrap:"wrap"}}>
              <div style={{width:48,height:48,borderRadius:13,background:C.navy,display:"flex",alignItems:"center",justifyContent:"center",fontSize:20}}>👤</div>
              <div style={{flex:1}}>
                <div style={{fontSize:20,fontWeight:900,color:C.navy}}><span style={{fontSize:13,color:C.textLight,marginRight:6}}>{student.info.className}</span>{student.info.name}</div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:4}}>
                  {classTeachers[student.info.className]&&<Bdg color={C.accent}>👨‍🏫 {classTeachers[student.info.className]}</Bdg>}
                  {student.info.isPreArch&&<Bdg color={C.accent}>예비건축사</Bdg>}
                  {student.info.isWorking&&<Bdg color={C.blue}>재직 중</Bdg>}
                  {(student.info.passedSessions||[]).map(sid=><Bdg key={sid} color={C.passed}>{SESSIONS.find(s=>s.id===sid)?.label} 합격</Bdg>)}
                  {(student.counseling||[]).length>0&&<Bdg color={C.accent} bg={C.accent+"18"}>💬 상담 {student.counseling.length}회</Bdg>}
                </div>
                {student.info.quickMemo&&<div style={{fontSize:11,color:C.warn,fontWeight:600,marginTop:4}}>📌 {student.info.quickMemo}</div>}
              </div>
              {!isReadOnly&&<button onClick={()=>setShowInfo(p=>!p)} style={{background:showInfo?C.navy:C.blue,border:"none",borderRadius:9,padding:"9px 16px",cursor:"pointer",fontWeight:700,color:"#fff",fontSize:13}}>{showInfo?"▲ 닫기":"✏️ 인적사항"}</button>}
            </div>
            {showInfo&&!isReadOnly&&<div style={{background:C.card,borderRadius:14,padding:24,border:`1.5px solid ${C.accent}60`,marginBottom:18}}><SecT>👤 인적사항</SecT><InfoForm info={student.info} onChange={info=>updSt(selectedId,s=>({...s,info}))} allClasses={allClasses}/></div>}

            {(()=>{
              const sameClass=students.filter(s=>s.info.className===student.info.className&&s.id!==student.id).sort((a,b)=>a.info.name.localeCompare(b.info.name,"ko"));
              if(!sameClass.length) return null;
              return(<div style={{marginBottom:14,background:C.bg,borderRadius:10,padding:"8px 12px",border:`1px solid ${C.border}`}}>
                <div style={{fontSize:10,fontWeight:700,color:C.textLight,marginBottom:6}}>{student.info.className} 다른 수강생 — 클릭해서 바로 이동</div>
                <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
                  {sameClass.map(s=>(
                    <button key={s.id}
                      onClick={()=>{setSelectedId(s.id);setShowInfo(false);setDetailTab("study");const fv=SESSIONS.find(sess=>!sess.subs.every(sub=>isPassed(sub.id,s.info)));if(fv){setActiveSess(fv.id);setActiveSub(fv.subs[0].id);}}}
                      style={{padding:"4px 10px",borderRadius:7,border:`1px solid ${C.border}`,background:C.card,color:C.textMid,cursor:"pointer",fontSize:11}}>
                      {s.info.name}
                      {hwSummary(s,hwTypes)<20&&<span style={{color:C.danger,marginLeft:3,fontSize:9}}>⚠</span>}
                      {(s.counseling||[]).length>0&&<span style={{color:C.accent,marginLeft:3,fontSize:9}}>💬</span>}
                    </button>
                  ))}
                </div>
              </div>);
            })()}
            <div style={{display:"flex",gap:8,marginBottom:18}}>
              {[["study","📚 학습"],["counseling","💬 상담"]].map(([k,l])=>(<button key={k} onClick={()=>setDetailTab(k)} style={{padding:"9px 20px",borderRadius:10,border:`1.5px solid ${detailTab===k?C.blue:C.border}`,background:detailTab===k?C.blue:C.card,color:detailTab===k?"#fff":C.textMid,fontWeight:700,cursor:"pointer",fontSize:13}}>{l}{k==="counseling"&&(student.counseling||[]).length>0&&<span style={{background:detailTab===k?"#ffffff33":C.accent+"22",color:detailTab===k?"#fff":C.accent,borderRadius:99,padding:"0 5px",fontSize:11,fontWeight:800,marginLeft:5}}>{student.counseling.length}</span>}</button>))}
            </div>
            {detailTab==="counseling"&&<div style={{background:C.card,borderRadius:14,padding:24,border:`1px solid ${C.border}`}}><SecT>💬 상담 기록</SecT><CounselingSection counseling={student.counseling||[]} readOnly={isReadOnly} onChange={records=>updSt(selectedId,s=>({...s,counseling:records}))}/></div>}
            {detailTab==="study"&&(
              <div>
                {student.info.className===INDIVIDUAL_CLASS&&<IndividualSchedulePanel student={student} readOnly={isReadOnly} onUpdate={(k,v)=>updSt(selectedId,s=>({...s,info:{...s.info,classSchedule:{...(s.info.classSchedule||{weekday:6,time:"09:00",startDate:"2026-04-04",holidays:[]}),[k]:v}}}))}/>}
                {student.info.className!==INDIVIDUAL_CLASS&&!classSchedules[student.info.className]&&(<div style={{background:"#FEF9EC",border:`1px solid ${C.accent}44`,borderRadius:12,padding:"12px 16px",marginBottom:14}}><div style={{fontSize:12,color:C.warn,fontWeight:800}}>⚠️ {student.info.className} 수업 일정이 없어요</div>{!isReadOnly&&<div style={{fontSize:11,color:C.textMid,marginTop:3}}>⚙️ 설정 → 📅 수업 일정 탭에서 설정해주세요</div>}</div>)}
                {(()=>{
                  const sched=getSchedule(student);
                  const classDates=sched?[...genClassDates(sched).filter(d=>d!==EXAM_DATE),EXAM_DATE]:[];
                  return (<div>
                    <div style={{background:C.card,borderRadius:14,padding:24,border:`1px solid ${C.border}`,marginBottom:16}}>
                      <SecT>📅 출석 현황 {sched&&<span style={{fontSize:11,color:C.textLight,fontWeight:400}}>— {WEEKDAY_KR[sched.weekday??6]}요일 {sched.time||""} · {Math.max(classDates.length-1,0)}회</span>}</SecT>
                      <AttendList classDates={classDates} attend={student.attend||{}} onAttendChange={isReadOnly?()=>{}:(att)=>updSt(selectedId,s=>({...s,attend:att}))} readOnly={isReadOnly}/>
                    </div>
                    <div style={{background:C.card,borderRadius:14,padding:24,border:`1px solid ${C.border}`,marginBottom:16}}>
                      <SecT>🔄 청강 / 보강 기록</SecT>
                      <MakeupSection makeups={student.makeups||[]} onChange={isReadOnly?()=>{}:(r)=>updSt(selectedId,s=>({...s,makeups:r}))} allClasses={allClasses} classDates={classDates.filter(d=>d!==EXAM_DATE)} readOnly={isReadOnly}/>
                    </div>
                  </div>);
                })()}
                {visibleSess.length===0?<div style={{textAlign:"center",padding:"40px 0",color:C.textLight,fontSize:16}}>🎉 모든 교시 합격!</div>:(
                  <div>
                    <div style={{display:"flex",gap:8,marginBottom:12,flexWrap:"wrap"}}>{visibleSess.map(sess=>(<button key={sess.id} onClick={()=>{setActiveSess(sess.id);setActiveSub(sess.subs[0].id);}} style={{padding:"8px 16px",borderRadius:10,border:`1.5px solid ${activeSess===sess.id?C.blue:C.border}`,background:activeSess===sess.id?C.blue:C.card,color:activeSess===sess.id?"#fff":C.textMid,fontWeight:700,cursor:"pointer",fontSize:13}}>{sess.label}</button>))}</div>
                    {(()=>{
                      const sess=SESSIONS.find(s=>s.id===activeSess);if(!sess)return null;
                      return (<div>
                        <div style={{display:"flex",gap:8,marginBottom:16,flexWrap:"wrap"}}>{sess.subs.map(sub=>(<button key={sub.id} onClick={()=>setActiveSub(sub.id)} style={{padding:"6px 13px",borderRadius:8,border:`1.5px solid ${activeSub===sub.id?C.accent:C.border}`,background:activeSub===sub.id?C.accent+"22":C.card,color:activeSub===sub.id?C.navy:C.textMid,fontWeight:600,cursor:"pointer",fontSize:12}}>{sub.name}</button>))}</div>
                        <div style={{background:C.card,borderRadius:12,padding:"12px 18px",marginBottom:16,border:`1.5px solid ${C.border}`,display:"flex",alignItems:"center",gap:16}}>
                          <Donut value={hwDone} total={hwTotal} color={C.blue} size={68}/>
                          <div style={{flex:1}}><div style={{fontWeight:700,fontSize:14,color:C.navy,marginBottom:5}}>{subName(activeSub)} 숙제</div><PBar value={pct(hwDone,hwTotal)} color={hwDone>=hwTotal*.7?C.success:hwDone>=hwTotal*.4?C.warn:C.blue} h={10}/><div style={{marginTop:3,fontSize:12,color:C.textMid}}>{hwDone}/{hwTotal}문제</div></div>
                        </div>
                        <div style={{display:"flex",flexDirection:"column",gap:16}}>
                          <div style={{background:C.card,borderRadius:14,padding:24,border:`1px solid ${C.border}`}}>
                            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:16,flexWrap:"wrap",gap:8}}>
                              <SecT>📝 숙제 이행률 (총 {hwTotal}문제)</SecT>
                              <div style={{display:"flex",gap:5}}>
                                {[["subject","과목별"],["type","문제 유형별"]].map(([k,l])=>(
                                  <button key={k} onClick={()=>setHwViewMode(k)} style={{padding:"5px 12px",borderRadius:8,border:`1.5px solid ${hwViewMode===k?C.blue:C.border}`,background:hwViewMode===k?C.blue:C.card,color:hwViewMode===k?"#fff":C.textMid,fontWeight:hwViewMode===k?700:400,cursor:"pointer",fontSize:11}}>{l}</button>
                                ))}
                              </div>
                            </div>
                            {hwViewMode==="subject"&&<HwAcc subjectId={activeSub} subjectData={curSubData} hwTypes={hwTypes} onToggle={isReadOnly?null:toggleHw} onToggleAll={isReadOnly?null:(typeId,checked)=>toggleHwAll(activeSub,typeId,checked)}/>}
                            {hwViewMode==="type"&&<HwTypeView student={student} hwTypes={hwTypes} onToggle={isReadOnly?null:toggleHw}/>}
                          </div>
                          <div style={{background:C.card,borderRadius:14,padding:24,border:`1px solid ${C.border}`}}>
                            <SecT>🎯 시험 성적</SecT>
                            <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",gap:16}}>
                              {[["mid","📋 중간고사"],["final","🏆 기말고사"]].map(([exam,label])=>{const d=curSubData?.[exam]||{};const updE=(f,v)=>{if(!isReadOnly)updSt(selectedId,s=>({...s,subjects:{...s.subjects,[activeSub]:{...curSubData,[exam]:{...d,[f]:v}}}}));};return(<div key={exam} style={{background:C.bg,borderRadius:12,padding:16}}><div style={{fontSize:13,fontWeight:700,color:C.navy,marginBottom:10}}>{label}</div><div style={{display:"flex",flexDirection:"column",gap:10}}><GSel label="계획 점수" value={d.plan||""} onChange={v=>updE("plan",v)}/><GSel label="작도 점수" value={d.work||""} onChange={v=>updE("work",v)}/><div><label style={{fontSize:11,fontWeight:600,color:C.textMid,display:"block",marginBottom:5}}>석차</label><input type="number" min="1" value={d.rank||""} onChange={e=>updE("rank",e.target.value)} disabled={isReadOnly} placeholder="등" style={{width:60,padding:"7px 10px",borderRadius:8,border:`1.5px solid ${C.border}`,fontSize:14,fontWeight:700,color:C.navy,textAlign:"center",outline:"none"}}/></div></div></div>);})}
                            </div>
                          </div>
                          <div style={{background:C.card,borderRadius:14,padding:24,border:`1px solid ${C.border}`}}>
                            <SecT>✍️ 담당 건축사 종합평가</SecT>
                            {isReadOnly?<div style={{background:C.bg,borderRadius:10,padding:14,fontSize:14,color:C.text,lineHeight:1.7,minHeight:60,whiteSpace:"pre-wrap"}}>{curSubData?.comment||<span style={{color:C.textLight}}>작성된 평가 없음</span>}</div>:<textarea value={curSubData?.comment||""} onChange={e=>updSub(activeSub,sd=>({...sd,comment:e.target.value}))} placeholder="수강생에 대한 종합 의견..." rows={5} style={{width:"100%",padding:"12px 14px",borderRadius:10,border:`1.5px solid ${C.blue}`,fontSize:14,resize:"vertical",fontFamily:"inherit",lineHeight:1.7,color:C.text,outline:"none",boxSizing:"border-box"}}/>}
                          </div>
                        </div>
                        <div style={{textAlign:"center",marginTop:24}}><button onClick={()=>setView("report")} style={{background:`linear-gradient(135deg,${C.navy},${C.blue})`,color:"#fff",border:"none",borderRadius:12,padding:"13px 32px",fontSize:15,fontWeight:800,cursor:"pointer"}}>📄 결과서 보기</button></div>
                      </div>);
                    })()}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
