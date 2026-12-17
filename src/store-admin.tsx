import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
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
const stockStates = {
  available:{label:'재고 있음',tone:'bg-emerald-100 text-emerald-900'},
  partial:{label:'일부 옵션 품절',tone:'bg-amber-100 text-amber-950'},
  out:{label:'품절',tone:'bg-red-100 text-red-900'},
}
type StockState = keyof typeof stockStates
const stockStateOf = (p:AdminProduct):StockState=>stockOf(p)===0?'out':p.product_options.some(o=>o.stock===0)?'partial':'available'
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
  return <SaveForm label={creating?'상품 등록':mode==='inventory'?'재고 저장':'상품 변경 저장'} onSave={async form=>{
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
  const inventory=mode==='inventory'
  const [rows,setRows]=useState<AdminProduct[]>([])
  const [categories,setCategories]=useState<AdminCategory[]>([])
  const [selected,setSelected]=useState('')
  const [adding,setAdding]=useState(false)
  const [addingOption,setAddingOption]=useState(false)
  const [query,setQuery]=useState('')
  const [stockState,setStockState]=useState<StockState|''>('')
  const [categoryId,setCategoryId]=useState('')
  const [visibility,setVisibility]=useState('')
  const [page,setPage]=useState(0)
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState(false)
  const [revision,setRevision]=useState(0)
  const editorTitle=useRef<HTMLHeadingElement>(null)
  const listTitle=useRef<HTMLHeadingElement>(null)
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
  const categoryLabels=new Map(categories.map(c=>[c.id,categoryName(c,categories)]))
  const categoryPath=(id:string)=>categoryLabels.get(id)??(id?`카테고리 코드 ${id}`:'분류 없음')
  const matchingCategories=new Set(categories.filter(c=>c.id===categoryId||c.parent_id===categoryId).map(c=>c.id))
  const filtered=rows.filter(row=>(!categoryId||matchingCategories.has(row.category_id))&&(!stockState||stockStateOf(row)===stockState)&&(!visibility||row.published===(visibility==='public'))&&`${row.id} ${row.name} ${categoryPath(row.category_id)} ${row.product_options.map(o=>o.name).join(' ')}`.toLowerCase().includes(term))
  const pageSize=8
  const pageCount=Math.max(1,Math.ceil(filtered.length/pageSize))
  const currentPage=Math.min(page,pageCount-1)
  const start=currentPage*pageSize
  const product=rows.find(row=>row.id===selected)
  async function saved(id:string) {
    onCatalogChange()
    const {data,error}=await getProducts(id)
    if(error||!data?.[0])throw new Error('변경은 저장했지만 목록을 갱신하지 못했습니다. 새로고침해 주세요.')
    const updated=data[0]
    setRows(old=>[...old.filter(row=>row.id!==id),updated].sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id)))
    setSelected(id);setAdding(false);setAddingOption(false)
  }
  const editLabel=inventory?'재고 수정':mode==='prices'?'가격 수정':'상품 편집'
  const focusEditor=()=>requestAnimationFrame(()=>editorTitle.current?.focus())
  return <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <section className={adminPanel}>
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 ref={listTitle} tabIndex={-1} className="scroll-m-5 text-lg font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">{inventory?'재고 목록':mode==='prices'?'상품 가격 목록':'상품 목록'}</h2>{mode==='products'&&<button className={adminPrimary} disabled={loading||error} onClick={()=>{setAdding(true);setSelected('');setAddingOption(false);focusEditor()}}>상품 등록</button>}</div>
      {inventory&&<p className="mt-1 text-sm text-slate-700">상품과 옵션의 재고를 확인하고 수량을 수정하세요.</p>}
      <div className="my-3 grid gap-3 border border-slate-200 bg-mist p-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><Field label="상품 검색"><input className={adminInput} type="search" value={query} placeholder="상품명, 코드, 카테고리, 옵션명" onChange={e=>{setQuery(e.target.value);setPage(0)}}/></Field></div>
          <Field label="카테고리"><select className={adminInput} value={categoryId} onChange={e=>{setCategoryId(e.target.value);setPage(0)}}><option value="">전체 카테고리</option>{categories.map(c=><option key={c.id} value={c.id}>{c.parent_id?categoryName(c,categories):`${c.name} 및 하위`}</option>)}</select></Field>
          {inventory?<Field label="재고 상태"><select className={adminInput} value={stockState} onChange={e=>{setStockState(e.target.value as StockState|'');setPage(0)}}><option value="">전체 상태</option>{Object.entries(stockStates).map(([value,state])=><option key={value} value={value}>{state.label}</option>)}</select></Field>:<Field label="공개 상태"><select className={adminInput} value={visibility} onChange={e=>{setVisibility(e.target.value);setPage(0)}}><option value="">전체 상태</option><option value="public">공개</option><option value="private">비공개</option></select></Field>}
      </div>
      {loading?<p role="status" className="text-sm">상품을 불러오는 중입니다…</p>:error?<><p role="alert" className="mb-2 text-sm text-red-800">상품을 불러오지 못했습니다.</p><button className={adminAction} onClick={()=>{setLoading(true);setRevision(n=>n+1)}}>다시 불러오기</button></>:<>
        <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm text-slate-700">전체 {rows.length.toLocaleString('ko-KR')}개 · 검색 결과 {filtered.length.toLocaleString('ko-KR')}개{filtered.length>0&&` · ${start+1}–${Math.min(start+pageSize,filtered.length)} 표시`}</p>
          {(query||categoryId||stockState||visibility)&&<button className={adminAction} onClick={()=>{setQuery('');setCategoryId('');setStockState('');setVisibility('');setPage(0)}}>필터 초기화</button>}
        </div>
        {filtered.length===0?<p className="border-y border-slate-200 py-8 text-center text-sm text-slate-700">조건에 맞는 상품이 없습니다.</p>:<ul className="divide-y divide-slate-200 border-y border-slate-200">
          {filtered.slice(start,start+pageSize).map(row=>{
            const stock=stockOf(row)
            const status=inventory?stockStates[stockStateOf(row)]:null
            return <li key={row.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-2 sm:px-3 ${selected===row.id?'bg-mist':''}`}>
              <div className="min-w-0 text-sm [overflow-wrap:anywhere]"><strong>{row.name}</strong><span className={`ml-1 inline-block rounded-sm px-1.5 py-0.5 align-middle text-xs ${status?.tone??'bg-slate-200 text-slate-800'}`}>{status?.label??(row.published?'공개':'비공개')}</span>
                <p className="mt-1 text-slate-700">{categoryPath(row.category_id)} · {row.id}</p>
                <p className="mt-1 text-slate-700">{inventory?`${row.product_options.length?'옵션 합계':'기본 재고'} ${stock.toLocaleString('ko-KR')}개`:<>판매가 {money(row.price)}{mode==='prices'&&row.regular_price!=null&&` · 정가 ${money(row.regular_price)}`}</>}</p>
              </div>
              <button className={selected===row.id?adminPrimary:adminAction} aria-pressed={selected===row.id} aria-controls="product-editor" onClick={()=>{setSelected(row.id);setAdding(false);setAddingOption(false);focusEditor()}}>{editLabel}<span className="sr-only">: {row.name}</span></button>
            </li>
          })}
        </ul>}
        {pageCount>1&&<nav aria-label={inventory?'재고 목록 페이지':'상품 목록 페이지'} className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <button className={adminAction} disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>이전</button>
          <span className="tabular-nums">{currentPage+1} / {pageCount} 페이지</span>
          <button className={adminAction} disabled={currentPage>=pageCount-1} onClick={()=>setPage(currentPage+1)}>다음</button>
        </nav>}
      </>}
    </section>
    <section id="product-editor" className={`${adminPanel} grid gap-4`}>
      <h2 ref={editorTitle} tabIndex={-1} className="scroll-m-5 text-lg font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 [overflow-wrap:anywhere]">{adding?'새 상품 등록':product?.name??editLabel}</h2>
      {(adding||product)&&<button className={`${adminAction} justify-self-start lg:hidden`} onClick={()=>listTitle.current?.focus()}>목록으로 돌아가기</button>}
      {product&&<p className="text-sm text-slate-700 [overflow-wrap:anywhere]">{categoryPath(product.category_id)} · {product.id}</p>}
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
      </>:<p className="text-sm text-slate-700">{inventory?'목록에서 재고를 수정할 상품을 선택하세요.':'목록에서 편집할 상품을 선택하세요.'}</p>}
    </section>
  </div>
}

const categoriesPerPage=8

function Categories({onCatalogChange}:{onCatalogChange:()=>void}) {
  const [rows,setRows]=useState<AdminCategory[]>([])
  const [id,setId]=useState('')
  const [query,setQuery]=useState('')
  const [group,setGroup]=useState('')
  const [visibility,setVisibility]=useState('')
  const [page,setPage]=useState(0)
  const [loading,setLoading]=useState(true)
  const [failed,setFailed]=useState(false)
  const editorTitle=useRef<HTMLHeadingElement>(null)
  async function load(){
    const {data,error}=await supabase.from('categories').select('*').order('position').order('id').returns<AdminCategory[]>()
    if(error)throw error
    setRows(data??[])
  }
  useEffect(()=>{void load().catch(()=>setFailed(true)).finally(()=>setLoading(false))},[])
  const selected=rows.find(row=>row.id===id)
  const roots=rows.filter(row=>!row.parent_id)
  const names=new Map(rows.map(row=>[row.id,row.name]))
  const term=query.trim().toLocaleLowerCase('ko')
  const filtered=rows.filter(row=>{
    const groupMatches=!group||(group==='roots'?!row.parent_id:row.id===group||row.parent_id===group)
    const visibilityMatches=!visibility||row.published===(visibility==='public')
    return groupMatches&&visibilityMatches&&`${row.parent_id?`${names.get(row.parent_id)??row.parent_id} / `:''}${row.name} ${row.id}`.toLocaleLowerCase('ko').includes(term)
  })
  const pageCount=Math.max(1,Math.ceil(filtered.length/categoriesPerPage))
  const currentPage=Math.min(page,pageCount-1)
  const start=currentPage*categoriesPerPage
  const hasFilters=Boolean(query||group||visibility)
  function openEditor(nextId:string){
    setId(nextId)
    requestAnimationFrame(()=>editorTitle.current?.focus())
  }
  return <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    <section aria-labelledby="category-list-title" className={adminPanel}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 id="category-list-title" className="text-lg font-semibold">카테고리 목록</h2><p className="mt-1 text-sm text-slate-700">이름이나 코드로 검색하고 분류별로 모아보세요.</p></div>
        {!loading&&!failed&&<button type="button" className={adminPrimary} onClick={()=>openEditor('')}>+ 새 카테고리</button>}
      </div>
      {loading?<p role="status" className="mt-4 text-sm">카테고리를 불러오는 중입니다…</p>:failed?<p role="alert" className="mt-4 text-sm text-red-800">카테고리를 불러오지 못했습니다. 새로고침해 주세요.</p>:<>
        <div className="my-4 grid gap-3 border border-slate-200 bg-mist p-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="카테고리 검색"><input className={adminInput} type="search" placeholder="예: 다이아몬드, 클래식, 01000000" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></Field></div>
          <Field label="카테고리 그룹"><select className={adminInput} value={group} onChange={e=>{setGroup(e.target.value);setPage(0)}}><option value="">전체 그룹</option><option value="roots">최상위만</option>{roots.map(row=><option key={row.id} value={row.id}>{row.name} 및 하위</option>)}</select></Field>
          <Field label="공개 상태"><select className={adminInput} value={visibility} onChange={e=>{setVisibility(e.target.value);setPage(0)}}><option value="">전체 상태</option><option value="public">공개</option><option value="private">비공개</option></select></Field>
        </div>
        <div className="mb-2 flex min-h-11 flex-wrap items-center justify-between gap-2">
          <p role="status" className="text-sm text-slate-700">전체 {rows.length.toLocaleString('ko-KR')}개 · <strong className="text-navy">결과 {filtered.length.toLocaleString('ko-KR')}개</strong>{filtered.length>0&&` · ${start+1}–${Math.min(start+categoriesPerPage,filtered.length)} 표시`}</p>
          {hasFilters&&<button type="button" className={adminAction} onClick={()=>{setQuery('');setGroup('');setVisibility('');setPage(0)}}>필터 초기화</button>}
        </div>
        {filtered.length===0?<p className="border-y border-slate-200 py-8 text-center text-sm text-slate-700">{hasFilters?'조건에 맞는 카테고리가 없습니다.':'등록된 카테고리가 없습니다.'}</p>:<ul className="divide-y divide-slate-200 border-y border-slate-200">
          {filtered.slice(start,start+categoriesPerPage).map(row=><li key={row.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-2 py-2 sm:px-3 ${id===row.id?'bg-mist':''}`}>
            <div className="min-w-0 text-sm [overflow-wrap:anywhere]">
              <p className="font-semibold">{row.name} <span className={`inline-block rounded-sm px-1.5 py-0.5 align-middle text-xs ${row.published?'bg-emerald-100 text-emerald-900':'bg-slate-200 text-slate-800'}`}>{row.published?'공개':'비공개'}</span></p>
              <p className="mt-1 text-slate-700">{row.parent_id?names.get(row.parent_id)??row.parent_id:'최상위'} · <span className="tabular-nums">{row.id}</span></p>
            </div>
            <button type="button" className={`${adminAction} ${id===row.id?'bg-navy text-white hover:text-navy':''}`} aria-pressed={id===row.id} aria-controls="category-editor" onClick={()=>openEditor(row.id)}>편집<span className="sr-only">: {row.name} ({row.id})</span></button>
          </li>)}
        </ul>}
        {pageCount>1&&<nav aria-label="카테고리 페이지" className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <button type="button" className={adminAction} disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>이전</button>
          <span className="tabular-nums">{currentPage+1} / {pageCount} 페이지</span>
          <button type="button" className={adminAction} disabled={currentPage===pageCount-1} onClick={()=>setPage(currentPage+1)}>다음</button>
        </nav>}
      </>}
    </section>
    <section id="category-editor" aria-labelledby="category-editor-title" className={`${adminPanel} min-w-0 [overflow-wrap:anywhere]`}>
      <div className="mb-4 border-b border-slate-200 pb-3"><h2 id="category-editor-title" ref={editorTitle} tabIndex={-1} className="scroll-m-5 text-lg font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">{selected?'카테고리 수정':'카테고리 등록'}</h2>
        {selected&&<p className="mt-1 text-sm text-slate-700">{selected.name} · {selected.id}</p>}
      </div>
      {!loading&&!failed&&<SaveForm key={id} label={selected?'변경 저장':'카테고리 등록'} onSave={async form=>{
        const name=text(form,'name')
        if(!name)throw new Error('카테고리 이름을 입력해 주세요.')
        const fields={name,position:number(form,'position'),published:form.has('published')}
        const newId=selected?.id??text(form,'id')
        const result=selected?await supabase.from('categories').update(fields).eq('id',selected.id).select('id').single():await supabase.from('categories').insert({id:newId,parent_id:text(form,'parent')||null,...fields}).select('id').single()
        if(result.error)throw result.error
        onCatalogChange()
        try{await load();setId(newId)}catch{throw new Error('변경은 저장했지만 목록을 갱신하지 못했습니다. 새로고침해 주세요.')}
      }}>
        {!selected&&<><Field label="카테고리 코드 (숫자 8자리)"><input className={adminInput} name="id" inputMode="numeric" pattern="[0-9]{8}" required/></Field><Field label="상위 카테고리"><select className={adminInput} name="parent" defaultValue={roots.some(row=>row.id===group)?group:''}><option value="">없음 (최상위)</option>{roots.map(row=><option value={row.id} key={row.id}>{row.name}</option>)}</select></Field></>}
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
