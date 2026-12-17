import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createClient, isAuthError, type Session } from '@supabase/supabase-js'
import { projectId, publicAnonKey } from '../utils/supabase/info'
import { shopName } from './brand'
import { AdminNav } from './admin-nav'

export const supabase = createClient(`https://${projectId}.supabase.co`, publicAnonKey)
const wrap = 'mx-auto w-full max-w-[1248px] px-5 py-10 sm:px-8 sm:py-14 lg:px-6'
const action = 'inline-flex min-h-11 items-center justify-center border border-navy px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-700'
const primary = `${action} bg-navy text-white`
const input = 'mt-1 min-h-11 w-full border border-slate-300 bg-white px-3 text-sm'
const gradeNames = {standard:'일반',silver:'실버',gold:'골드'} as const
type Profile = {id:string;display_name:string;grade:keyof typeof gradeNames;points:number;created_at:string}
const date = (value:string) => new Date(value).toLocaleDateString('ko-KR')
const fmt = (value:number) => value.toLocaleString('ko-KR')
type AuthMode = 'login'|'join'|'forgot'|'reset'
const titles = {login:'회원 로그인',join:'회원가입',forgot:'비밀번호 찾기',reset:'새 비밀번호 설정'}

export function useMembership() {
  const [session,setSession]=useState<Session|null|undefined>(undefined)
  const [admin,setAdmin]=useState(false)
  const [recovery,setRecovery]=useState(false)
  useEffect(()=>{
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,next)=>{
      setSession(next)
      if(event==='PASSWORD_RECOVERY'){
        setRecovery(true)
        location.hash='/reset'
      }
      if(event==='SIGNED_OUT')setRecovery(false)
    })
    return ()=>subscription.unsubscribe()
  },[])
  const userId=session?.user.id
  useEffect(()=>{
    let active=true
    setAdmin(false)
    if(userId)supabase.rpc('is_mall_admin').then(({data})=>{if(active)setAdmin(data===true)})
    return ()=>{active=false}
  },[userId])
  return {session,admin,recovery}
}
export async function signOut() {
  const {error}=await supabase.auth.signOut({scope:'local'})
  if(error)throw error
}
function authRedirect() {
  const url=new URL(location.href)
  url.hash=''
  url.search=''
  return url.href
}
export function AuthPage({mode,recovery,returnToPurchase=false}:{mode:AuthMode;recovery:boolean;returnToPurchase?:boolean}) {
  const [busy,setBusy]=useState(false)
  const [feedback,setFeedback]=useState({text:'',error:false})
  const [done,setDone]=useState(false)
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form=new FormData(e.currentTarget)
    const email=String(form.get('email')??'').trim()
    const password=String(form.get('password')??'')
    const name=String(form.get('name')??'').trim()
    if((mode==='join'||mode==='reset')&&password!==form.get('confirmation')){setFeedback({text:'비밀번호 확인이 일치하지 않습니다.',error:true});return}
    if(mode==='join'&&!name){setFeedback({text:'표시 이름을 입력해 주세요.',error:true});return}
    setBusy(true)
    setFeedback({text:'',error:false})
    try{
      if(mode==='login'){
        const {error}=await supabase.auth.signInWithPassword({email,password})
        if(error)throw error
        location.hash=returnToPurchase?'/buy':'/account'
      }else if(mode==='join'){
        const {data,error}=await supabase.auth.signUp({email,password,options:{data:{display_name:name},emailRedirectTo:authRedirect()}})
        if(error)throw error
        if(data.session){location.hash='/account';return}
        setDone(true)
        setFeedback({text:'입력한 주소로 가입 확인 메일이 오는지 확인해 주세요.',error:false})
      }else if(mode==='forgot'){
        const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:authRedirect()})
        if(error)throw error
        setDone(true)
        setFeedback({text:'가입된 주소라면 비밀번호 재설정 안내를 받게 됩니다.',error:false})
      }else if(recovery){
        const {error}=await supabase.auth.updateUser({password})
        if(error)throw error
        await signOut()
        setDone(true)
        setFeedback({text:'비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.',error:false})
      }
    }catch(error){
      if(mode==='join'&&isAuthError(error)&&error.code==='email_address_invalid'){
        setFeedback({text:'유효한 이메일 주소를 입력해 주세요. 가입 확인 메일을 받을 수 있는 주소인지 확인해 주세요.',error:true})
      }else{
        setFeedback({text:mode==='login'?'로그인할 수 없습니다. 이메일 확인 여부와 로그인 정보를 확인해 주세요.':'요청을 완료하지 못했습니다. 입력 내용과 Supabase 인증 설정을 확인한 후 다시 시도해 주세요.',error:true})
      }
    }finally{setBusy(false)}
  }
  return <section className={wrap}><div className="mx-auto max-w-[490px] border border-slate-200 bg-white p-5 sm:p-8">
    <p className="font-editorial text-lg font-bold tracking-widest text-gold">{shopName} / MEMBERS</p><h1 className="mt-1 text-3xl font-semibold">{titles[mode]}</h1>
    <p className="mt-4 border-l-2 border-gold bg-[#f3eee5] p-3 text-sm leading-6">미리보기에서는 실제 고객 정보 대신 테스트 계정을 사용해 주세요.</p>
    {returnToPurchase&&<p className="mt-3 text-sm">로그인하면 선택한 상품의 주문을 이어갈 수 있습니다.</p>}
    {!done&&(mode!=='reset'||recovery)&&<form className="mt-5 grid gap-4" onSubmit={submit}>
      {mode==='join'&&<label className="text-sm font-semibold">표시 이름<input name="name" autoComplete="nickname" maxLength={40} required className={input}/></label>}
      {mode!=='reset'&&<label className="text-sm font-semibold">이메일<input name="email" type="email" autoComplete="email" required className={input}/></label>}
      {mode!=='forgot'&&<label className="text-sm font-semibold">비밀번호{mode!=='login'&&' (8자 이상)'}<input name="password" type="password" autoComplete={mode==='login'?'current-password':'new-password'} minLength={mode==='login'?undefined:8} required className={input}/></label>}
      {(mode==='join'||mode==='reset')&&<label className="text-sm font-semibold">비밀번호 확인<input name="confirmation" type="password" autoComplete="new-password" minLength={8} required className={input}/></label>}
      {mode==='join'&&<label className="flex min-h-11 items-start gap-3 text-sm leading-6"><input type="checkbox" required className="mt-1 size-4 shrink-0 accent-navy"/><span>테스트 계정의 이메일과 표시 이름이 Supabase에 저장되는 것을 확인했습니다.</span></label>}
      <button disabled={busy} className={primary}>{busy?'처리 중…':mode==='forgot'?'재설정 안내 보내기':titles[mode]}</button>
    </form>}
    {mode==='reset'&&!recovery&&!done&&<p className="mt-4 text-sm">유효한 재설정 메일 링크에서 새 비밀번호를 설정할 수 있습니다.</p>}
    {feedback.text&&<p role={feedback.error?'alert':'status'} className={`mt-4 text-sm leading-6 ${feedback.error?'text-red-700':'text-ink'}`}>{feedback.text}</p>}
    {returnToPurchase&&<a className={`${action} mt-4`} href="#/buy/guest">비회원 구매로 계속</a>}
    <nav aria-label="회원 메뉴" className="mt-3 flex flex-wrap gap-x-4 text-sm">{mode!=='login'&&<a className="inline-flex min-h-11 items-center underline" href="#/login">로그인</a>}{mode!=='join'&&<a className="inline-flex min-h-11 items-center underline" href="#/join">회원가입</a>}{mode!=='forgot'&&<a className="inline-flex min-h-11 items-center underline" href="#/forgot">비밀번호 찾기</a>}</nav>
  </div></section>
}

export function AccountPage({session,admin}:{session:Session|null|undefined;admin:boolean}) {
  const [profile,setProfile]=useState<Profile|null>(null)
  const [error,setError]=useState(false)
  const id=session?.user.id
  useEffect(()=>{
    let active=true
    if(id)supabase.from('member_profiles').select('*').eq('id',id).single<Profile>().then(({data,error})=>{
      if(active){setProfile(data);setError(Boolean(error))}
    })
    return ()=>{active=false}
  },[id])
  return <section className={wrap}><h1 className="mb-6 text-3xl font-semibold">마이페이지</h1>
    {session===undefined?<p role="status">로그인 확인 중…</p>:!session?<a className={primary} href="#/login">로그인하기</a>:<>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="border border-slate-200 bg-white p-5"><h2 className="font-semibold">내 계정</h2><p className="mt-3 text-sm">{profile?.display_name??'회원'}</p><p className="mt-1 text-sm [overflow-wrap:anywhere]">{session.user.email}</p></div>
        <div className="border border-slate-200 bg-white p-5"><h2 className="font-semibold">회원 등급</h2><p className="mt-3 text-lg">{profile?gradeNames[profile.grade]:'—'}</p></div>
        <div className="border border-slate-200 bg-white p-5"><h2 className="font-semibold">보유 적립금</h2><p className="mt-3 text-lg">{profile?`${fmt(profile.points)}점`:'—'}</p></div>
      </div>
      {error&&<p role="alert" className="mt-4 text-sm text-red-700">회원 정보를 아직 불러올 수 없습니다. 회원 DB 설정을 확인해 주세요.</p>}
      <div className="mt-5 flex flex-wrap gap-2"><a className={primary} href="#/orders">주문내역</a><a className={action} href="#/saved">찜바구니</a>{admin&&<a className={action} href="#/admin">관리자</a>}<button className={action} onClick={()=>void signOut().then(()=>{location.hash='/login'}).catch(()=>setError(true))}>로그아웃</button></div>
    </>}
  </section>
}

function PointHistory({memberId,revision}:{memberId:string;revision:number}) {
  type Change = {id:number;points_delta:number;reason:string;created_at:string}
  const [history,setHistory]=useState<Change[]|null>(null)
  const [failed,setFailed]=useState(false)
  const [page,setPage]=useState(0)
  const size=8
  useEffect(()=>{
    let active=true
    setHistory(null)
    setFailed(false)
    void supabase.from('member_changes').select('id,points_delta,reason,created_at').eq('member_id',memberId).neq('points_delta',0).order('created_at',{ascending:false}).order('id',{ascending:false}).range(page*size,(page+1)*size).returns<Change[]>().then(({data,error})=>{
      if(active){setHistory(data??[]);setFailed(Boolean(error))}
    })
    return ()=>{active=false}
  },[memberId,page,revision])
  return <section className="mt-4 border-t border-slate-300 pt-4">
    <h3 className="mb-2 font-semibold">포인트 변경 내역</h3>
    {failed?<p role="alert" className="text-sm text-red-800">변경 내역을 불러오지 못했습니다.</p>:!history?<p role="status" className="text-sm">내역을 불러오는 중입니다…</p>:history.length===0?<p className="text-sm">변경 내역이 없습니다.</p>:<ul className="divide-y divide-slate-300">
      {history.slice(0,size).map(row=><li key={row.id} className="py-2 text-sm [overflow-wrap:anywhere]"><strong>{row.points_delta>0?'+':''}{fmt(row.points_delta)}점</strong> · {date(row.created_at)}<p className="mt-1 text-slate-700">{row.reason}</p></li>)}
    </ul>}
    {(page>0||(history?.length??0)>size)&&<div className="mt-2 flex flex-wrap items-center gap-2 text-sm"><button className={action} disabled={page===0||!history} onClick={()=>setPage(n=>n-1)}>이전</button><span>{page+1} 페이지</span><button className={action} disabled={(history?.length??0)<=size} onClick={()=>setPage(n=>n+1)}>다음</button></div>}
  </section>
}

const memberPageSize=8

export function AdminPage({session,admin,pointsOnly=false}:{session:Session|null|undefined;admin:boolean;pointsOnly?:boolean}) {
  const [members,setMembers]=useState<Profile[]>([])
  const [page,setPage]=useState(0)
  const [hasNext,setHasNext]=useState(false)
  const [selected,setSelected]=useState<Profile|null>(null)
  const [feedback,setFeedback]=useState('')
  const [busy,setBusy]=useState(false)
  const [loading,setLoading]=useState(false)
  const [roles,setRoles]=useState<Record<string,'owner'|'admin'>|null>(null)
  const [accessFeedback,setAccessFeedback]=useState({text:'',error:false})
  const [search,setSearch]=useState('')
  const [draftSearch,setDraftSearch]=useState('')
  const [grade,setGrade]=useState('')
  const [listError,setListError]=useState(false)
  const editorTitle=useRef<HTMLHeadingElement>(null)
  const listTitle=useRef<HTMLHeadingElement>(null)
  const [historyRevision,setHistoryRevision]=useState(0)
  useEffect(()=>{
    if(!admin||!session)return
    let active=true
    setLoading(true)
    setMembers([])
    setRoles(null)
    setListError(false)
    let query=supabase.from('member_profiles').select('*')
    if(search)query=query.ilike('display_name',`%${search.replace(/[\\%_]/g,'\\$&')}%`)
    if(grade)query=query.eq('grade',grade)
    query.order('created_at',{ascending:false}).order('id').range(page*memberPageSize,(page+1)*memberPageSize).returns<Profile[]>().then(async ({data,error})=>{
      if(!active)return
      setLoading(false)
      if(error){setListError(true);setHasNext(false);return}
      const visible=(data??[]).slice(0,memberPageSize)
      setMembers(visible)
      setHasNext((data?.length??0)>memberPageSize)
      if(pointsOnly||!visible.length)return
      const access=await supabase.rpc('mall_admin_access',{p_members:visible.map(member=>member.id)})
      if(!active)return
      if(access.error){setAccessFeedback({text:'관리자 권한 정보를 불러오지 못했습니다. 권한 관리 SQL이 적용됐는지 확인해 주세요.',error:true});return}
      setRoles(access.data)
    })
    return ()=>{active=false}
  },[admin,session,page,search,grade,pointsOnly])
  function resetSelection(){
    setSelected(null);setFeedback('');setAccessFeedback({text:'',error:false})
  }
  async function changeAccess(member:Profile) {
    if(!roles||busy||roles[member.id]==='owner')return
    const grant=roles[member.id]!=='admin'
    const verb=grant?'부여':'회수'
    if(!window.confirm(`${member.display_name} 회원의 관리자 권한을 ${verb}할까요?`))return
    setBusy(true)
    setAccessFeedback({text:'',error:false})
    try{
      const {error}=await supabase.rpc('set_mall_admin_access',{p_member:member.id,p_grant:grant})
      if(error)throw error
      setRoles(old=>{
        if(!old)return old
        const next={...old}
        if(grant)next[member.id]='admin'
        else delete next[member.id]
        return next
      })
      setAccessFeedback({text:`${member.display_name} 회원의 관리자 권한을 ${grant?'부여':'회수'}했습니다.`,error:false})
    }catch{setAccessFeedback({text:'관리자 권한을 변경하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.',error:true})}
    finally{setBusy(false)}
  }
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if(!selected||busy)return
    const form=new FormData(e.currentTarget)
    setBusy(true)
    setFeedback('')
    try{
      const delta=Number(form.get('points'))
      if(pointsOnly&&delta===0){setFeedback('지급하거나 차감할 포인트를 입력해 주세요.');return}
      const change={p_member:selected.id,p_points_delta:delta,p_reason:String(form.get('reason'))}
      const request=pointsOnly?supabase.rpc('adjust_mall_member_points',change):supabase.rpc('change_mall_member',{...change,p_grade:String(form.get('grade'))})
      const {data,error}=await request.single<Profile>()
      if(error||!data)throw error
      setMembers(old=>old.flatMap(member=>member.id!==data.id?[member]:!grade||data.grade===grade?[data]:[]))
      setSelected(pointsOnly?data:null)
      setHistoryRevision(n=>n+1)
      setFeedback(pointsOnly?'포인트 변경을 저장했습니다.':'회원 정보를 저장했습니다.')
    }catch{setFeedback('저장하지 못했습니다. 권한, 변경 사유와 적립금 잔액을 확인해 주세요.')}
    finally{setBusy(false)}
  }
  return <section className={wrap}><p className="font-editorial text-lg font-bold tracking-widest text-gold">{shopName} / ADMIN</p><h1 className="mb-6 text-3xl font-semibold">{pointsOnly?'포인트 관리':'회원관리'}</h1>
    {session===undefined?<p role="status">로그인 확인 중…</p>:!session?<a className={primary} href="#/login">관리자 계정으로 로그인</a>:!admin?<p className="border border-slate-200 bg-white p-5">회원관리는 권한을 부여받은 관리자만 사용할 수 있습니다.</p>:<>
      <AdminNav current={pointsOnly?'points':'members'}/>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_310px]">
        <div className="border border-slate-200 bg-white p-4">
          <h2 ref={listTitle} tabIndex={-1} className="mb-3 scroll-m-5 text-lg font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">회원 목록</h2>
          <form className="mb-4 flex flex-wrap items-end gap-2 border border-slate-200 bg-mist p-3" onSubmit={event=>{event.preventDefault();resetSelection();setPage(0);setSearch(draftSearch.trim())}}>
            <label className="min-w-0 flex-1 basis-40 text-sm font-semibold">회원 검색<input type="search" value={draftSearch} onChange={event=>setDraftSearch(event.target.value)} placeholder="표시 이름" maxLength={40} className={input}/></label><button className={action} disabled={busy}>검색</button>
            <label className="basis-full text-sm font-semibold">회원 등급<select className={`${input} sm:max-w-xs`} value={grade} disabled={busy} onChange={event=>{resetSelection();setPage(0);setGrade(event.target.value)}}><option value="">전체 등급</option>{Object.entries(gradeNames).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
            {(search||draftSearch||grade)&&<button type="button" className={action} disabled={busy} onClick={()=>{resetSelection();setPage(0);setSearch('');setDraftSearch('');setGrade('')}}>필터 초기화</button>}
          </form>
          {loading?<p role="status" className="py-4 text-sm">회원 목록을 불러오는 중…</p>:listError?<p role="alert" className="py-4 text-sm text-red-800">회원 목록을 불러오지 못했습니다. 새로고침해 주세요.</p>:!members.length?<p className="py-4 text-sm">조건에 맞는 회원이 없습니다.</p>:<>
            <p role="status" className="mb-2 text-sm text-slate-700">{page*memberPageSize+1}–{page*memberPageSize+members.length}번째 결과</p>
            <ul className="divide-y divide-slate-200 border-y border-slate-200">{members.map(member=><li key={member.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-2 text-sm ${selected?.id===member.id?'bg-mist':''}`}><div className="min-w-0 [overflow-wrap:anywhere]"><strong>{member.display_name}</strong>{roles?.[member.id]&&<span className="ml-2 font-semibold text-gold">{roles[member.id]==='owner'?'최초 관리자':'관리자'}</span>}<p className="mt-1 text-slate-700">{gradeNames[member.grade]} · {fmt(member.points)}점 · {date(member.created_at)} 가입</p></div><button aria-pressed={selected?.id===member.id} aria-controls="member-editor" disabled={busy} className={selected?.id===member.id?primary:action} onClick={()=>{setSelected(member);setFeedback('');if(roles)setAccessFeedback({text:'',error:false});requestAnimationFrame(()=>editorTitle.current?.focus())}}>{pointsOnly?'포인트 관리':'편집'}<span className="sr-only">: {member.display_name}</span></button></li>)}</ul>
          </>}
          {(page>0||hasNext)&&<nav aria-label="회원 목록 페이지" className="mt-3 flex flex-wrap items-center justify-between gap-2"><button className={action} disabled={!page||loading||busy} onClick={()=>{resetSelection();setPage(page-1)}}>이전</button><span className="text-sm">{page+1} 페이지</span><button disabled={!hasNext||loading||busy} className={action} onClick={()=>{resetSelection();setPage(page+1)}}>다음</button></nav>}
        </div>
        <div id="member-editor" className="min-w-0 border border-slate-200 bg-mist p-4 [overflow-wrap:anywhere]"><h2 ref={editorTitle} tabIndex={-1} className="scroll-m-5 text-lg font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">{pointsOnly?'포인트 지급·차감':'회원 상세'}</h2>{selected&&<button className={`${action} mt-3 bg-white lg:hidden`} onClick={()=>listTitle.current?.focus()}>목록으로 돌아가기</button>}{selected?<form key={`${selected.id}:${historyRevision}`} onSubmit={save} className="mt-3 grid gap-3">
          <p className="text-sm"><strong>{selected.display_name}</strong> · {fmt(selected.points)}점</p>
          {!pointsOnly&&<label className="text-sm font-semibold">회원 등급<select name="grade" defaultValue={selected.grade} className={input}>{Object.entries(gradeNames).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>}
          <label className="text-sm font-semibold">적립금 변경 (음수로 차감)<input className={input} name="points" type="number" defaultValue={0} min={-Math.min(selected.points,1000000)} max={1000000} step={1} required/></label>
          <label className="text-sm font-semibold">변경 사유<input name="reason" className={input} maxLength={200} required/></label>
          <button className={primary} disabled={busy}>{busy?'저장 중…':'변경 저장'}</button>
        </form>:<p className="mt-3 text-sm text-slate-600">목록에서 편집할 회원을 선택해 주세요.</p>}
        {feedback&&<p role="status" className="mt-3 text-sm">{feedback}</p>}
        {selected&&pointsOnly&&<PointHistory key={`${selected.id}:${historyRevision}`} memberId={selected.id} revision={historyRevision}/>}
        {selected&&roles&&<div className="mt-4 grid gap-2 border-t border-slate-300 pt-4">
          <h3 className="text-sm font-semibold">관리자 권한</h3>
          {roles[selected.id]==='owner'?<p className="text-sm">최초 관리자의 권한은 이 화면에서 회수할 수 없습니다.</p>:<>
            <p className="text-sm">{roles[selected.id]==='admin'?'회원 및 주문·배송 관리를 할 수 있습니다.':'권한을 부여하면 회원 및 주문·배송 관리를 할 수 있습니다.'}</p>
            <button type="button" className={`${action} bg-white focus-visible:outline-2 focus-visible:outline-offset-2`} disabled={busy} onClick={()=>void changeAccess(selected)}>관리자 권한 {roles[selected.id]==='admin'?'회수':'부여'}</button>
          </>}
        </div>}
        {accessFeedback.text&&<p role={accessFeedback.error?'alert':'status'} className={`mt-3 text-sm ${accessFeedback.error?'text-red-700':''}`}>{accessFeedback.text}</p>}</div>
      </div>
    </>}
  </section>
}
