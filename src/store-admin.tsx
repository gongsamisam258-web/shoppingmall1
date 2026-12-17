import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AdminNav, adminAction, adminInput, adminPanel, adminPrimary, adminSections, adminWrap } from './admin-nav'
import { shopName } from './brand'
import type { Category, Option, Product } from './catalog'
import { supabase } from './members'

type ProductMode = 'products'|'inventory'|'prices'
type AdminProduct = Product & {published:boolean}
type AdminCategory = Category & {published:boolean}
type Save = (form:FormData)=>Promise<void>
const money = (n:number)=>`${n.toLocaleString('ko-KR')}원`
const text = (form:FormData,key:string)=>String(form.get(key)??'').trim()
const number = (form:FormData,key:string)=>Number(text(form,key))
const stockOf = (p:AdminProduct)=>p.product_options.length?p.product_options.reduce((total,o)=>total+o.stock,0):p.stock
const categoryName = (c:AdminCategory, all:AdminCategory[])=>`${c.parent_id?`${all.find(row=>row.id===c.parent_id)?.name??c.parent_id} / `:''}${c.name}${c.published?'':' (비공개)'}`
const errorCopy = '저장하지 못했습니다. 권한, 중복 코드, 입력값과 운영 관리 SQL 적용 여부를 확인해 주세요.'
const productColumns = 'id,category_id,name,summary,regular_price,price,points,stock,status,image,brand,published,product_options(id,name,price,stock)'

function Field({label,children}:{label:string;children:ReactNode}) {
  return <label className="block min-w-0 text-sm font-semibold">{label}{children}</label>
}
function Numeric({label,name,value,required=true,min=0}:{label:string;name:string;value?:number|null;required?:boolean;min?:number}) {
  return <Field label={label}><input className={adminInput} type="number" name={name} defaultValue={value??''} min={min} max={2147483647} step={1} required={required}/></Field>
}
function SaveForm({children,onSave,label='변경 저장'}:{children:ReactNode;onSave:Save;label?:string}) {
  const [busy,setBusy]=useState(false)
  const [feedback,setFeedback]=useState({text:'',error:false})
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(busy)return
    const data=new FormData(event.currentTarget)
    setBusy(true)
    setFeedback({text:'',error:false})
    try{await onSave(data);setFeedback({text:'저장했습니다.',error:false})}
    catch(e){setFeedback({text:e instanceof Error?e.message:errorCopy,error:true})}
    finally{setBusy(false)}
  }
  return <form onSubmit={submit}>
    <fieldset disabled={busy} className="grid min-w-0 gap-3">{children}<button className={`${adminPrimary} justify-self-start`}>{busy?'저장 중…':label}</button></fieldset>
    {feedback.text&&<p className={`mt-3 text-sm ${feedback.error?'text-red-800':''}`} role={feedback.error?'alert':'status'}>{feedback.text}</p>}
  </form>
}
async function getProducts(id?:string) {
  const query=supabase.from('products').select(productColumns)
  return (id?query.eq('id',id):query).order('name').order('id').returns<AdminProduct[]>()
}

function ProductForm({product,categories,mode,onSaved}:{product?:AdminProduct;categories:AdminCategory[];mode:ProductMode;onSaved:(id:string)=>Promise<void>}) {
  const creating=!product
  return <SaveForm label={creating?'상품 등록':'상품 변경 저장'} onSave={async form=>{
    const id=product?.id??text(form,'id')
    const fields:Record<string,unknown>={}
    if(mode==='products'){
      const name=text(form,'name')
      const image=text(form,'image')
      if(!name||!(/^(\/(?!\/)|https:\/\/)/i.test(image)))throw new Error('상품명과 이미지 주소(HTTPS 또는 쇼핑몰 내부 경로)를 확인해 주세요.')
      Object.assign(fields,{name,image,category_id:text(form,'category'),summary:text(form,'summary'),brand:text(form,'brand'),status:number(form,'status'),published:form.has('published')})
    }
    if(creating||mode==='prices'){
      const price=number(form,'price')
      const regular_price=text(form,'regular_price')===''?null:number(form,'regular_price')
      if(regular_price!==null&&regular_price<price)throw new Error('정가는 판매가보다 낮을 수 없습니다.')
      Object.assign(fields,{price,regular_price,points:number(form,'points')})
    }
    if(creating||(mode==='inventory'&&!product?.product_options.length))fields.stock=number(form,'stock')
    const query=creating?supabase.from('products').insert({id,...fields}):supabase.from('products').update(fields).eq('id',id)
    if(mode==='inventory'&&product)query.eq('stock',product.stock)
    const {error}=await query.select('id').single()
    if(error?.code==='PGRST116'&&mode==='inventory')throw new Error('재고가 변경되었습니다. 새로고침해 최신 수량을 확인한 뒤 다시 저장해 주세요.')
    if(error)throw error
    await onSaved(id)
  }}>
    {mode==='products'&&<>
      {creating&&<Field label="상품 코드"><input className={adminInput} name="id" required maxLength={48} pattern={'[A-Za-z0-9_\\-]+'} placeholder="JG-001"/></Field>}
      <Field label="상품명"><input className={adminInput} name="name" required maxLength={120} defaultValue={product?.name}/></Field>
      <Field label="카테고리"><select className={adminInput} name="category" required defaultValue={product?.category_id??''}><option value="" disabled>카테고리를 선택하세요</option>{categories.map(c=><option key={c.id} value={c.id}>{categoryName(c,categories)}</option>)}</select></Field>
      <Field label="상품 이미지 주소"><input className={adminInput} name="image" required maxLength={500} placeholder="/jewelry/1.webp 또는 https://…" defaultValue={product?.image}/></Field>
      <Field label="브랜드"><input className={adminInput} name="brand" maxLength={80} defaultValue={product?.brand}/></Field>
      <Field label="상품 설명"><textarea className={`${adminInput} py-2`} name="summary" rows={3} maxLength={3000} defaultValue={product?.summary}/></Field>
      <Field label="진열 분류"><select className={adminInput} name="status" defaultValue={product?.status??0}><option value={0}>일반</option><option value={4}>세일</option><option value={9}>신상품</option></select></Field>
      <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="published" className="size-4 accent-navy focus-visible:outline-2 focus-visible:outline-offset-2" defaultChecked={product?.published??false}/>쇼핑몰에 공개</label>
    </>}
    {(creating||mode==='prices')&&<>
      <Numeric label="판매가 (원)" name="price" value={product?.price??0}/>
      <Numeric label="정가 (원, 선택)" name="regular_price" value={product?.regular_price} required={false}/>
      <Numeric label="상품 1개당 구매 적립 포인트" name="points" value={product?.points??0}/>
      <p className="text-sm text-slate-700">운영 출고 승인 시 적립액을 확정하고 회원 배송 완료 시 자동 적립합니다.</p>
    </>}
    {(creating||mode==='inventory')&&<Numeric label="기본 재고 (개)" name="stock" value={product?.stock??0}/>}
  </SaveForm>
}

function OptionForm({product,option,mode,onSaved}:{product:AdminProduct;option?:Option;mode:ProductMode;onSaved:(id:string)=>Promise<void>}) {
  return <SaveForm label={option?'옵션 변경 저장':'옵션 추가'} onSave={async form=>{
    const fields:Record<string,unknown>={}
    if(mode==='products'||!option){
      const name=text(form,'name')
      if(!name)throw new Error('옵션 이름을 입력해 주세요.')
      fields.name=name
    }
    if(mode==='prices'||!option)fields.price=number(form,'price')
    if(mode==='inventory'||!option)fields.stock=number(form,'stock')
    const query=option?supabase.from('product_options').update(fields).eq('product_id',product.id).eq('id',option.id):supabase.from('product_options').insert({product_id:product.id,...fields})
    if(mode==='inventory'&&option)query.eq('stock',option.stock)
    const {error}=await query.select('id').single()
    if(error?.code==='PGRST116'&&mode==='inventory')throw new Error('재고가 변경되었습니다. 새로고침해 최신 수량을 확인한 뒤 다시 저장해 주세요.')
    if(error)throw error
    await onSaved(product.id)
  }}>
    {(mode==='products'||!option)&&<Field label="옵션 이름"><input className={adminInput} name="name" required maxLength={100} defaultValue={option?.name}/></Field>}
    {(mode==='prices'||!option)&&<Numeric label="옵션 판매가 (원)" name="price" value={option?.price??product.price}/>}
    {(mode==='inventory'||!option)&&<Numeric label="옵션 재고 (개)" name="stock" value={option?.stock??0}/>}
  </SaveForm>
}

function Products({mode,onCatalogChange}:{mode:ProductMode;onCatalogChange:()=>void}) {
  const [rows,setRows]=useState<AdminProduct[]>([])
  const [categories,setCategories]=useState<AdminCategory[]>([])
  const [selected,setSelected]=useState('')
  const [adding,setAdding]=useState(false)
  const [addingOption,setAddingOption]=useState(false)
  const [query,setQuery]=useState('')
  const [soldOut,setSoldOut]=useState(false)
  const [page,setPage]=useState(0)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState(false)
  const [revision,setRevision]=useState(0)
  useEffect(()=>{
    let active=true
    void Promise.all([getProducts(),supabase.from('categories').select('*').order('position').order('id').returns<AdminCategory[]>()]).then(([products,groups])=>{
      if(!active)return
      setRows(products.data??[]);setCategories(groups.data??[])
      setError(Boolean(products.error||groups.error));setLoading(false)
    })
    return ()=>{active=false}
  },[revision])
  const term=query.trim().toLowerCase()
  const filtered=rows.filter(row=>(!soldOut||stockOf(row)===0)&&`${row.id} ${row.name} ${row.product_options.map(o=>o.name).join(' ')}`.toLowerCase().includes(term))
  const currentPage=Math.min(page,Math.max(0,Math.ceil(filtered.length/15)-1))
  const product=rows.find(row=>row.id===selected)
  async function saved(id:string) {
    onCatalogChange()
    const {data,error}=await getProducts(id)
    if(error||!data?.[0])throw new Error('변경은 저장했지만 목록을 갱신하지 못했습니다. 새로고침해 주세요.')
    const updated=data[0]
    setRows(old=>[...old.filter(row=>row.id!==id),updated].sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id)))
    setSelected(id);setAdding(false);setAddingOption(false)
  }
  return <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <section className={adminPanel}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">상품 목록</h2>{mode==='products'&&<button className={adminPrimary} disabled={loading||error} onClick={()=>{setAdding(true);setSelected('');setAddingOption(false)}}>상품 등록</button>}</div>
      <div className="my-3 grid gap-2">
        <Field label="상품 검색"><input className={adminInput} type="search" value={query} placeholder="상품명, 상품 코드, 옵션명" onChange={e=>{setQuery(e.target.value);setPage(0)}}/></Field>
        {mode==='inventory'&&<label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-navy focus-visible:outline-2" checked={soldOut} onChange={e=>{setSoldOut(e.target.checked);setPage(0)}}/>품절 상품만 보기</label>}
      </div>
      {loading?<p role="status" className="text-sm">상품을 불러오는 중입니다…</p>:error?<><p role="alert" className="mb-2 text-sm text-red-800">상품을 불러오지 못했습니다.</p><button className={adminAction} onClick={()=>{setLoading(true);setRevision(n=>n+1)}}>다시 불러오기</button></>:<>
        <p className="mb-2 text-sm text-slate-700">검색 결과 {filtered.length.toLocaleString('ko-KR')}개</p>
        {filtered.length===0?<p className="text-sm">조건에 맞는 상품이 없습니다.</p>:<ul className="divide-y divide-slate-200">
          {filtered.slice(currentPage*15,(currentPage+1)*15).map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0 text-sm [overflow-wrap:anywhere]"><strong>{row.name}</strong><p className="mt-1 text-slate-700">{row.id} · {row.published?'공개':'비공개'} · {money(row.price)} · {stockOf(row)>0?`재고 ${stockOf(row)}개`:'품절'}</p></div>
            <button className={adminAction} aria-pressed={selected===row.id} onClick={()=>{setSelected(row.id);setAdding(false);setAddingOption(false)}}>편집<span className="sr-only">: {row.name}</span></button>
          </li>)}
        </ul>}
        {filtered.length>15&&<div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <button className={adminAction} disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>이전</button>
          <span>{currentPage+1} / {Math.ceil(filtered.length/15)} 페이지</span>
          <button className={adminAction} disabled={(currentPage+1)*15>=filtered.length} onClick={()=>setPage(currentPage+1)}>다음</button>
        </div>}
      </>}
    </section>
    <section className={`${adminPanel} grid gap-4`}>
      <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{adding?'새 상품 등록':product?.name??'상품 상세'}</h2>
      {adding?<ProductForm key="new" categories={categories} mode="products" onSaved={saved}/>:product?<>
        {mode==='inventory'&&product.product_options.length>0?<p className="text-sm text-slate-700">옵션 합계: {stockOf(product)}개. 옵션 상품은 각 옵션의 재고를 수정하세요.</p>:<ProductForm key={product.id} product={product} categories={categories} mode={mode} onSaved={saved}/>}
        {(product.product_options.length>0||mode==='products')&&<div className="grid gap-3 border-t border-slate-200 pt-4">
          <h3 className="font-semibold">상품 옵션</h3>
          {product.product_options.map(option=><details key={option.id} className="border border-slate-200 px-3">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 [overflow-wrap:anywhere]">{option.name} · {money(option.price)} · {option.stock}개</summary>
            <div className="pb-3"><OptionForm product={product} option={option} mode={mode} onSaved={saved}/></div>
          </details>)}
          {mode==='products'&&<><button className={`${adminAction} justify-self-start`} aria-expanded={addingOption} onClick={()=>setAddingOption(!addingOption)}>{addingOption?'옵션 추가 닫기':'옵션 추가'}</button>
            {addingOption&&<><p className="text-sm text-slate-700">옵션을 추가하면 고객이 옵션을 선택해서 구매하게 됩니다.</p><OptionForm key={product.id} product={product} mode={mode} onSaved={saved}/></>}
          </>}
        </div>}
      </>:<p className="text-sm text-slate-700">목록에서 편집할 상품을 선택하세요.</p>}
    </section>
  </div>
}

function Categories({onCatalogChange}:{onCatalogChange:()=>void}) {
  const [rows,setRows]=useState<AdminCategory[]>([])
  const [id,setId]=useState('')
  const [loading,setLoading]=useState(true)
  const [failed,setFailed]=useState(false)
  async function load(){
    const {data,error}=await supabase.from('categories').select('*').order('position').order('id').returns<AdminCategory[]>()
    if(error)throw error
    setRows(data??[])
  }
  useEffect(()=>{void load().catch(()=>setFailed(true)).finally(()=>setLoading(false))},[])
  const selected=rows.find(row=>row.id===id)
  return <div className="grid items-start gap-5 lg:grid-cols-2">
    <section className={adminPanel}><h2 className="mb-3 text-lg font-semibold">카테고리 목록</h2>
      {loading?<p role="status" className="text-sm">분류를 불러오는 중입니다…</p>:failed?<p role="alert" className="text-sm text-red-800">카테고리를 불러오지 못했습니다. 새로고침해 주세요.</p>:<ul className="divide-y divide-slate-200">{rows.map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span className="min-w-0 [overflow-wrap:anywhere]">{categoryName(row,rows)} · {row.id}</span><button className={adminAction} aria-pressed={id===row.id} onClick={()=>setId(row.id)}>편집<span className="sr-only">: {row.name}</span></button>
      </li>)}</ul>}
    </section>
    <section className={adminPanel}><div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{selected?'카테고리 수정':'카테고리 등록'}</h2>{selected&&<button className={adminAction} onClick={()=>setId('')}>새 카테고리</button>}</div>
      {!loading&&!failed&&<SaveForm key={id} onSave={async form=>{
        const name=text(form,'name')
        if(!name)throw new Error('카테고리 이름을 입력해 주세요.')
        const fields={name,position:number(form,'position'),published:form.has('published')}
        const newId=selected?.id??text(form,'id')
        const result=selected?await supabase.from('categories').update(fields).eq('id',selected.id).select('id').single():await supabase.from('categories').insert({id:newId,parent_id:text(form,'parent')||null,...fields}).select('id').single()
        if(result.error)throw result.error
        onCatalogChange()
        try{await load();setId(newId)}catch{throw new Error('변경은 저장했지만 목록을 갱신하지 못했습니다. 새로고침해 주세요.')}
      }}>
        {!selected&&<><Field label="카테고리 코드 (숫자 8자리)"><input className={adminInput} name="id" inputMode="numeric" pattern="[0-9]{8}" required/></Field><Field label="상위 카테고리"><select className={adminInput} name="parent"><option value="">없음 (최상위)</option>{rows.filter(row=>!row.parent_id).map(row=><option value={row.id} key={row.id}>{row.name}</option>)}</select></Field></>}
        {selected?.parent_id&&<p className="text-sm text-slate-700">상위 카테고리: {rows.find(row=>row.id===selected.parent_id)?.name??selected.parent_id}</p>}
        <Field label="카테고리 이름"><input className={adminInput} name="name" required maxLength={80} defaultValue={selected?.name}/></Field>
        <Numeric label="진열 순서 (작은 번호가 먼저)" name="position" value={selected?.position??0}/>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input name="published" type="checkbox" className="size-4 accent-navy focus-visible:outline-2" defaultChecked={selected?.published??false}/>쇼핑몰에 공개</label>
        <p className="text-sm text-slate-700">비공개 분류의 상품은 쇼핑몰에서 표시되지 않습니다.</p>
      </SaveForm>}
    </section>
  </div>
}

export function StoreAdmin({session,admin,section,onCatalogChange}:{session:Session|null|undefined;admin:boolean;section:string;onCatalogChange:()=>void}) {
  const title=adminSections.find(([id])=>id===section)?.[1]??'쇼핑몰 관리'
  return <section className={adminWrap}>
    <p className="text-sm font-bold tracking-widest text-gold">{shopName} / ADMIN</p>
    <h1 className="mb-5 mt-1 text-3xl font-semibold">{title}</h1>
    {session===undefined?<p role="status">로그인 확인 중…</p>:!session?<a className={adminPrimary} href="#/login">관리자 계정으로 로그인</a>:!admin?<p className={adminPanel}>관리자 권한이 있는 계정만 사용할 수 있습니다.</p>:<>
      <AdminNav current={section}/>
      {section==='products'||section==='inventory'||section==='prices'?<Products key={section} mode={section} onCatalogChange={onCatalogChange}/>:section==='categories'?<Categories onCatalogChange={onCatalogChange}/>:!section?<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {adminSections.map(([id,label,description])=><a key={id} href={`#/admin/${id}`} className={`${adminPanel} block border-t-2 border-t-gold hover:bg-mist focus-visible:outline-2 focus-visible:outline-offset-2`}><h2 className="mb-2 text-lg font-semibold">{label}</h2><p className="text-sm text-slate-700">{description}</p></a>)}
        <p className="border-l-2 border-gold bg-mist p-4 text-sm sm:col-span-2 lg:col-span-3">운영 출고 승인 시 상품·옵션 재고가 차감되고 배송 완료 시 회원 포인트가 적립됩니다. 실제 결제와 택배사 자동 접수는 연결되어 있지 않습니다.</p>
      </div>:<p className={adminPanel}>존재하지 않는 관리 메뉴입니다. <a className="underline" href="#/admin">관리 홈으로 돌아가기</a></p>}
    </>}
  </section>
}
