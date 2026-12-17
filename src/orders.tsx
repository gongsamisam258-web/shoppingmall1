import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './members'
import { shopName } from './brand'
import { AdminNav } from './admin-nav'

export type OrderLine = {productId:string;optionId:number|null;quantity:number;name:string;optionName?:string|null;unitPrice:number}
const paymentLabels = {pending:'결제 대기',success:'모의 결제 완료',failure:'모의 결제 실패',cancelled:'모의 결제 취소'}
const shippingLabels = {ready:'배송 대기',preparing:'배송 준비 중',shipped:'발송 완료',delivered:'배송 완료'}
export type PaymentResult = Exclude<keyof typeof paymentLabels, 'pending'>
type ShippingStatus = keyof typeof shippingLabels
export type TestOrder = {
  id:string; buyer_type:'member'|'guest'; items:OrderLine[]; subtotal:number; shipping_fee:number; total:number;
  payment_status:keyof typeof paymentLabels; shipping_status:ShippingStatus;
  carrier:string|null; tracking_number:string|null; created_at:string
  fulfillment_approved_at:string|null; fulfillment_cancelled_at:string|null; fulfillment_points:number
}
export type OrderAccess = {id:string;guestKey:string|null}
function parseOrder(data:unknown) {
  return data&&typeof data==='object'&&'id' in data&&typeof data.id==='string'&&'items' in data&&Array.isArray(data.items)?data as TestOrder:null
}
export async function createTestOrder(access:OrderAccess, items:OrderLine[]) {
  const {data,error}=await supabase.rpc('create_mall_test_order',{
    p_id:access.id,p_guest_key:access.guestKey,p_items:items.map(({productId,optionId,quantity})=>({productId,optionId,quantity}))
  })
  return {data:parseOrder(data),error}
}
export async function payTestOrder(access:OrderAccess, result:PaymentResult) {
  const {data,error}=await supabase.rpc('pay_mall_test_order',{p_id:access.id,p_guest_key:access.guestKey,p_result:result})
  const status:PaymentResult|null=data==='success'||data==='failure'||data==='cancelled'?data:null
  return {data:status,error}
}

const wrap = 'mx-auto w-full max-w-[1248px] px-5 py-12 sm:px-8 lg:px-6'
const action = 'inline-flex min-h-11 items-center justify-center border border-navy bg-white px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-700'
const primary = `${action} bg-navy! text-white disabled:bg-slate-100!`
const input = 'mt-1 min-h-11 w-full border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2'
const panel = 'border border-slate-200 bg-white p-4 sm:p-6'
const note = 'border-l-2 border-gold bg-[#f3eee5] p-4 text-sm leading-6'
const columns = 'id,buyer_type,items,subtotal,shipping_fee,total,payment_status,shipping_status,carrier,tracking_number,created_at,fulfillment_approved_at,fulfillment_cancelled_at,fulfillment_points'
const orderPageSize = 15
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const carriers = ['CJ대한통운','우체국택배','롯데택배','한진택배']
const nextStatuses = {ready:'preparing',preparing:'shipped',shipped:'delivered',delivered:null} as const
const won = (amount:number) => `${amount.toLocaleString('ko-KR')}원`

function OrderCard({order,children}:{order:TestOrder;children?:React.ReactNode}) {
  const date = new Intl.DateTimeFormat('ko-KR',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Seoul'}).format(new Date(order.created_at))
  const approved=Boolean(order.fulfillment_approved_at)
  const cancelled=Boolean(order.fulfillment_cancelled_at)
  return <article className={panel}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><p className="text-sm text-slate-700">{date} · {order.buyer_type==='member'?'회원 구매':'비회원 구매'}</p><h2 className="mt-1 text-base font-semibold [overflow-wrap:anywhere]">주문번호 {order.id}</h2></div>
      <div className="flex flex-wrap gap-2 text-sm"><span className="bg-mist px-3 py-1.5 font-semibold">{paymentLabels[order.payment_status]}</span>{order.payment_status==='success'&&<span className="border border-slate-300 px-3 py-1.5">{cancelled?'출고 취소':`${approved?'운영 · ':'테스트 · '}${shippingLabels[order.shipping_status]}`}</span>}</div>
    </div>
    <ul aria-label="주문 상품" className="my-4 divide-y divide-slate-200 border-y border-slate-200 text-sm">
      {order.items.map(item=><li key={`${item.productId}-${item.optionId}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5">
        <span className="font-semibold">{item.name}{item.optionName&&<span className="ml-2 font-normal text-slate-700">{item.optionName}</span>}</span>
        <span>{item.quantity}개 · {won(item.unitPrice*item.quantity)}</span>
      </li>)}
    </ul>
    <div className="flex flex-wrap justify-between gap-2 text-sm"><p>{order.tracking_number?`${approved?'등록 운송장':'테스트 배송'}: ${order.carrier} · ${order.tracking_number}`:`주문상 배송비 ${won(order.shipping_fee)}`}</p><p>합계 <strong>{won(order.total)}</strong></p></div>
    {approved&&!cancelled&&order.fulfillment_points>0&&<p className="mt-2 text-sm">{order.shipping_status==='delivered'?'적립 완료':'배송 완료 시 적립'}: <strong>{order.fulfillment_points.toLocaleString('ko-KR')}점</strong></p>}
    {children}
  </article>
}

function ShippingForm({order,onSave}:{order:TestOrder;onSave:(order:TestOrder,message:string,stockChanged?:boolean)=>void}) {
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const approved=Boolean(order.fulfillment_approved_at)
  const next=nextStatuses[order.shipping_status]
  if(order.payment_status!=='success'||order.fulfillment_cancelled_at||!next)return null
  async function changeFulfillment(event:FormEvent<HTMLFormElement>, action:'approve'|'cancel') {
    event.preventDefault()
    if(busy||!new FormData(event.currentTarget).has('confirm'))return
    setBusy(true)
    setError('')
    try {
      const {data,error}=await supabase.rpc('manage_mall_fulfillment',{p_id:order.id,p_action:action})
      const updated=parseOrder(data)
      if(error||!updated)throw error
      onSave(updated,action==='approve'?'운영 출고를 승인하고 재고를 차감했습니다.':'출고를 취소하고 재고를 복구했습니다.',true)
    } catch {
      setError(action==='approve'?'출고를 승인하지 못했습니다. 현재 주문 상태, 상품 공개 여부, 옵션 및 재고를 확인해 주세요.':'출고를 취소하지 못했습니다. 이미 발송됐는지 확인해 주세요.')
    } finally {
      setBusy(false)
    }
  }
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(busy||!next)return
    const form=new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const {data,error}=await supabase.rpc('ship_mall_test_order',{
        p_id:order.id,p_status:next,p_carrier:form.get('carrier'),p_tracking_number:String(form.get('tracking')??'').trim().toUpperCase()
      })
      const updated=parseOrder(data)
      if(error||!updated)throw error
      onSave(updated,next==='shipped'&&approved?'외부에서 접수한 운송장을 등록했습니다.':'배송 상태를 저장했습니다.')
    } catch (error) {
      setError(error&&typeof error==='object'&&'message' in error&&String(error.message).startsWith('Points out of range')?'회원 포인트 한도 또는 회원 상태를 확인해 주세요. 배송 완료와 적립은 아직 처리되지 않았습니다.':'배송 상태를 저장하지 못했습니다. 주문 상태와 입력값을 확인하고 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }
  return <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
    {((!approved&&order.shipping_status==='ready')||(approved&&order.shipping_status!=='shipped'))&&<form onSubmit={event=>void changeFulfillment(event,approved?'cancel':'approve')} className="space-y-2 bg-mist p-3">
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input name="confirm" type="checkbox" required disabled={busy} className="size-4 shrink-0 accent-navy focus-visible:outline-2 focus-visible:outline-offset-2"/>
        {approved?'아직 발송하지 않았으며 차감된 재고를 복구합니다.':'모의 결제는 실제 결제가 아닙니다. 외부 주문·출고 정보를 확인했고 운영 재고를 차감합니다.'}
      </label>
      <button className={action} disabled={busy}>{approved?'출고 취소 및 재고 복구':'운영 출고 승인'}</button>
    </form>}
    <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
    {next==='shipped'?<>
      {approved&&<p className="text-sm text-slate-700 sm:col-span-3">택배사에서 먼저 접수한 뒤 운송장을 입력해 주세요. 이 화면에서 택배사에 접수하거나 배송 상태를 자동 조회하지 않습니다.</p>}
      <label className="text-sm font-semibold">택배사<select name="carrier" required defaultValue="" className={input}><option value="" disabled>택배사 선택</option>{carriers.map(carrier=><option key={carrier}>{carrier}</option>)}</select></label>
      <label className="text-sm font-semibold">{approved?'운송장 번호':'테스트 운송장 번호'}<input name="tracking" autoComplete="off" disabled={busy} required placeholder={approved?'숫자만 입력':'TEST-12345'} inputMode={approved?'numeric':undefined} pattern={approved?'[0-9]{8,20}':'TEST-[A-Za-z0-9\\-]{3,25}'} maxLength={approved?20:30} className={input}/></label>
    </>:<p className="self-center text-sm text-slate-700 sm:col-span-2">{approved?'운영':'테스트'} 배송 · 다음 상태: {shippingLabels[next]}</p>}
    <button className={primary} disabled={busy}>{busy?'저장 중…':next==='shipped'?(approved?'운송장 등록':'테스트 발송 등록'):`${approved?'':'테스트 '}${shippingLabels[next]} 처리`}</button>
    </form>
    {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
  </div>
}

function OrderList({memberId,manage=false,onStockChange}:{memberId:string;manage?:boolean;onStockChange?:()=>void}) {
  const [orders,setOrders]=useState<TestOrder[]>([])
  const [status,setStatus]=useState('')
  const [page,setPage]=useState(0)
  const [more,setMore]=useState(false)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState(false)
  const [feedback,setFeedback]=useState('')
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    let active=true
    setLoading(true)
    setError(false)
    let query=supabase.from('mall_test_orders').select(columns)
    if(!manage)query=query.eq('member_id',memberId)
    if(manage&&status)query=query.eq('payment_status',status)
    void query.order('created_at',{ascending:false}).order('id').range(page*orderPageSize,(page+1)*orderPageSize).returns<TestOrder[]>().then(({data,error})=>{
      if(!active)return
      setOrders(data?.slice(0,orderPageSize)??[])
      setMore((data?.length??0)>orderPageSize)
      setError(Boolean(error))
      setLoading(false)
    })
    return ()=>{active=false}
  },[manage,memberId,page,status,revision])
  return <div className="space-y-4">
    {manage&&<label className="block max-w-xs text-sm font-semibold">모의 결제 상태
      <select className={input} value={status} onChange={event=>{setStatus(event.target.value);setPage(0);setFeedback('');setLoading(true)}}>
        <option value="">전체</option>{Object.entries(paymentLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select>
    </label>}
    {feedback&&<p role="status" className="text-sm font-semibold">{feedback}</p>}
    {loading?<p role="status" className={panel}>주문을 불러오는 중입니다…</p>:error?<div className={panel}><p role="alert" className="mb-3 text-sm text-red-800">주문을 불러올 수 없습니다. Supabase 주문 마이그레이션과 연결 상태를 확인해 주세요.</p><button className={action} onClick={()=>setRevision(n=>n+1)}>다시 불러오기</button></div>:orders.length?orders.map(order=><OrderCard key={order.id} order={order}>
      {manage&&<ShippingForm key={`${order.shipping_status}:${order.fulfillment_approved_at}:${order.fulfillment_cancelled_at}`} order={order} onSave={(updated,message,stockChanged)=>{setOrders(previous=>previous.map(row=>row.id===updated.id?updated:row));setFeedback(`주문 ${updated.id.slice(0,8)} · ${message}`);if(stockChanged)onStockChange?.()}}/>}
    </OrderCard>):<p className={panel}>표시할 테스트 주문이 없습니다.</p>}
    {(page>0||more)&&<nav aria-label="주문 목록 페이지" className="flex items-center gap-3 text-sm">
      <button className={action} disabled={page===0||loading} onClick={()=>{setPage(page-1);setLoading(true)}}>이전</button><span>{page+1} 페이지</span><button className={action} disabled={!more||loading} onClick={()=>{setPage(page+1);setLoading(true)}}>다음</button>
    </nav>}
  </div>
}

export function OrdersPage({session,manage=false,admin=false,onStockChange}:{session:Session|null|undefined;manage?:boolean;admin?:boolean;onStockChange?:()=>void}) {
  const heading=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{heading.current?.focus()},[])
  return <section className={wrap}>
    <p className="mb-2 text-sm font-semibold tracking-widest text-gold">{shopName} / {manage?'ADMIN':'MY ORDERS'}</p>
    <h1 ref={heading} tabIndex={-1} className="mb-5 text-3xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">{manage?'주문·배송 관리':'내 주문내역'}</h1>
    {session===undefined?<p role="status">로그인 확인 중…</p>:!session?<a className={primary} href="#/login">{manage?'관리자 계정으로 로그인':'회원 로그인'}</a>:manage&&!admin?<p className={panel}>주문·배송 관리는 권한을 부여받은 관리자만 사용할 수 있습니다.</p>:<>
      {manage?<AdminNav current="orders"/>:<nav aria-label="주문 메뉴" className="mb-4 flex flex-wrap gap-2"><a className={action} href="#/account">마이페이지</a><a className={action} href="#/guest-orders">비회원 주문조회</a></nav>}
      <p className={`${note} mb-5`}>{manage?'모의 결제만으로 재고나 포인트는 바뀌지 않습니다. 외부에서 확인한 주문만 운영 출고로 승인하세요. 승인 시 재고가 차감되고 배송 완료 시 회원 포인트가 적립됩니다.':'실제 청구는 하지 않습니다. 운영 출고로 승인된 주문만 등록 운송장과 회원 적립 상태를 표시합니다.'}</p>
      <OrderList key={session.user.id} memberId={session.user.id} manage={manage} onStockChange={onStockChange}/>
    </>}
  </section>
}

export function GuestOrdersPage() {
  const [order,setOrder]=useState<TestOrder|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  async function lookup(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(busy)return
    const form=new FormData(event.currentTarget)
    const id=String(form.get('id')??'').trim()
    const key=String(form.get('key')??'').trim()
    setOrder(null)
    setError('')
    if(!uuid.test(id)||!uuid.test(key)){setError('주문번호와 조회 코드를 확인해 주세요.');return}
    setBusy(true)
    try {
      const {data,error}=await supabase.rpc('read_mall_guest_order',{p_id:id,p_guest_key:key})
      const found=parseOrder(data)
      if(error)setError('주문을 조회할 수 없습니다. 잠시 후 다시 시도해 주세요.')
      else if(!found)setError('일치하는 비회원 주문이 없습니다. 주문번호와 조회 코드를 확인해 주세요.')
      else setOrder(found)
    } catch {
      setError('주문을 조회할 수 없습니다. 잠시 후 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }
  return <section className={wrap}>
    <h1 className="mb-3 text-3xl font-semibold">비회원 주문조회</h1>
    <p className="mb-5 text-sm leading-6 text-slate-700">테스트 주문 접수 화면에서 받은 주문번호와 조회 코드를 입력해 주세요.</p>
    <form onSubmit={lookup} className={`${panel} mb-5 grid max-w-xl gap-4`}>
      <label className="text-sm font-semibold">주문번호<input className={input} name="id" required maxLength={40} autoComplete="off" spellCheck={false}/></label>
      <label className="text-sm font-semibold">조회 코드<input className={input} name="key" type="password" required maxLength={40} autoComplete="off"/></label>
      <button className={primary} disabled={busy}>{busy?'조회 중…':'주문 조회'}</button>
      {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
    </form>
    {order&&<div><p role="status" className="mb-3 text-sm">테스트 주문을 찾았습니다.</p><OrderCard order={order}/></div>}
  </section>
}
