import { useEffect, useRef, useState, type ReactNode } from 'react'
import { shopName } from './brand'
import { readCatalog, sampleCategories, sampleProducts, type Product } from './catalog'
import { AccountPage, AdminPage, AuthPage, useMembership } from './members'
import { createTestOrder, GuestOrdersPage, OrdersPage, payTestOrder, type OrderAccess, type OrderLine, type PaymentResult, type TestOrder } from './orders'
import { StoreAdmin } from './store-admin'

const shell = 'mx-auto w-full max-w-[1248px] px-5 sm:px-8 lg:px-6'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 border border-navy px-5 text-sm font-semibold'
const field = 'min-h-11 w-full border border-slate-300 bg-white px-3 text-sm'
const won = (n:number) => `${n.toLocaleString('ko-KR')}원`
const percent = (p:Product) => p.regular_price && p.regular_price>p.price ? Math.round((p.regular_price-p.price)*100/p.regular_price) : 0
const categoryLink = (id:string) => `#/category/${id}`
const productLink = (id:string) => `#/product/${id}`
const promos = [['best','BEST PRODUCTS'],['sale','SALE PRODUCTS'],['new','NEW ARRIVAL']]
const keywords = ['다이아몬드','진주','골드','커플링']
const slides = [
  {label:'THE SIGNATURE COLLECTION', lines:['Timeless','Brilliance'], text:'오래도록 빛나는, 당신만의 주얼리', link:'#/category/01000000', image:'/jewelry/hero.webp'},
  {label:'THE PEARL COLLECTION', lines:['Softly','Luminous'], text:'은은한 빛을 머금은 진주의 우아함', link:'#/category/02000000', image:'/jewelry/2.webp'},
  {label:'THE GOLD COLLECTION', lines:['Golden','Moments'], text:'매일의 순간에 더하는 따뜻한 골드', link:'#/category/07000000', image:'/jewelry/4.webp'},
]
function Icon({name,size=20}:{name:string;size?:number}) {
  const paths:Record<string,ReactNode> = {
    gem:<><path d="M3 9 7 4h10l4 5-9 11L3 9Z"/><path d="M3 9h18M7 4l2 5 3 11 3-11 2-5"/></>,
    search:<><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/></>,
    left:<path d="M20 12H4m6-6-6 6 6 6"/>,right:<path d="M4 12h16m-6-6 6 6-6 6"/>,
    menu:<path d="M3 6h18M3 12h18M3 18h18"/>, close:<path d="m6 6 12 12M6 18 18 6"/>,
    bag:<><path d="M5 8h14l1 13H4L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></>,
    eye:<><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2"/></>,
    up:<path d="m6 15 6-6 6 6"/>, heart:<path d="M20 9c0 4-8 9-8 9s-8-5-8-9a4 4 0 0 1 8-1 4 4 0 0 1 8 1Z"/>,
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>
}
function Photo({src,alt,className='',eager=false}:{src:string;alt:string;className?:string;eager?:boolean}) {
  const [missing,setMissing]=useState('')
  return missing===src ? <div role="img" aria-label={`${alt || '주얼리'} 이미지 없음`} className={`grid place-items-center bg-[#eee7dc] text-gold ${className}`}><Icon name="gem" size={35}/></div> : <img src={src} alt={alt} loading={eager?'eager':'lazy'} onError={()=>setMissing(src)} className={`block object-cover ${className}`}/>
}
function Arrow({direction,onClick,disabled=false}:{direction:'left'|'right';onClick:()=>void;disabled?:boolean}) {
  return <button type="button" disabled={disabled} aria-label={direction==='left'?'이전':'다음'} onClick={onClick} className="grid size-11 shrink-0 place-items-center border border-current/25 transition hover:bg-current/10 disabled:opacity-40"><Icon name={direction}/></button>
}
function Brand({ wordmark = false }: { wordmark?: boolean }) {
  return <a href="#/" aria-label={`${shopName} 홈`} className="inline-flex flex-col items-center justify-center gap-0.5">
    <span className="text-gold"><Icon name="gem" size={29}/></span><span className={`font-editorial leading-[.85] font-semibold sm:text-[48px] ${wordmark?'whitespace-nowrap text-[clamp(28px,8.5vw,40px)] tracking-[.075em] uppercase':'text-[40px] tracking-[.12em]'}`}>{shopName}</span><span className="text-xs font-semibold tracking-[.34em] text-gold">FINE JEWELRY</span>
  </a>
}
function Heading({title,sub}:{title:string;sub:string}) {
  return <div className="mb-8 text-center"><div className="flex items-center justify-center gap-4 sm:gap-6"><span className="h-px w-8 bg-[#9a784b] sm:w-13"/><h2 className="font-editorial text-4xl font-semibold leading-none tracking-[.055em] sm:text-5xl">{title}</h2><span className="h-px w-8 bg-[#9a784b] sm:w-13"/></div><p className="mt-3 text-sm text-slate-600">{sub}</p></div>
}
function Cards({items}:{items:Product[]}) {
  if(!items.length) return <p className="border-y border-slate-200 py-16 text-center text-sm text-slate-600">표시할 상품이 없습니다.</p>
  return <div className="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-4 md:gap-x-6">{items.map(p=><a href={productLink(p.id)} key={p.id} className="group block min-w-0">
    <div className="relative overflow-hidden bg-[#eee7dc]"><Photo src={p.image} alt={p.name} className="aspect-square w-full transition-transform duration-500 group-hover:scale-105"/>{percent(p)>0&&<span className="absolute top-3 right-3 bg-navy px-2 py-1 text-xs font-semibold text-white">{percent(p)}%</span>}{p.stock===0&&<span className="absolute bottom-3 left-3 bg-white px-2 py-1 text-xs font-semibold">품절</span>}</div>
    <p className="mt-3 line-clamp-2 text-sm font-semibold">{p.name}</p><div className="mt-1 flex flex-wrap items-baseline gap-x-2">{percent(p)>0&&p.regular_price&&<del className="text-sm text-slate-600">{won(p.regular_price)}</del>}<strong className="text-[#1c4f95]">{won(p.price)}</strong></div>{p.points>0&&<p className="mt-1 text-sm text-slate-600">구매 적립 {p.points.toLocaleString('ko-KR')}점</p>}
  </a>)}</div>
}
type CartLine = {productId:string;optionId:number|null;quantity:number}
type TestItem = OrderLine
const sameLine = (a:CartLine,b:CartLine) => a.productId===b.productId&&a.optionId===b.optionId
const checkoutSteps = ['장바구니','주문하기','주문접수','결제하기']
function OrderSteps({current,direct=false}:{current:number;direct?:boolean}) {
  const steps=direct?checkoutSteps.slice(1):checkoutSteps
  return <ol aria-label="테스트 주문 진행 단계" className={`mb-7 grid grid-cols-2 gap-2 ${direct?'sm:grid-cols-3':'sm:grid-cols-4'}`}>{steps.map((step,i)=><li key={step} aria-current={i===(direct?current-1:current)?'step':undefined} className={`flex min-h-11 items-center gap-2 border px-3 text-sm ${i===(direct?current-1:current)?'border-navy bg-navy font-semibold text-white':'border-slate-200 bg-white text-slate-700'}`}><span aria-hidden="true" className="font-editorial text-lg">0{i+1}</span>{step}</li>)}</ol>
}
export default function App() {
  const {session,admin,recovery}=useMembership()
  const [catalog,setCatalog]=useState({categories:sampleCategories,products:sampleProducts,live:false})
  const [catalogRevision,setCatalogRevision]=useState(0)
  const [route,setRoute]=useState(location.hash.slice(1)||'/')
  const [query,setQuery]=useState('')
  const [inside,setInside]=useState('')
  const [sort,setSort]=useState('new')
  const [page,setPage]=useState(1)
  const [mega,setMega]=useState(false)
  const [slide,setSlide]=useState(0)
  const [roll,setRoll]=useState(0)
  const [feature,setFeature]=useState(0)
  const [cart,setCart]=useState<CartLine[]>([])
  const [directLine,setDirectLine]=useState<CartLine|null>(null)
  const [recent,setRecent]=useState<string[]>([])
  const [saved,setSaved]=useState<string[]>([])
  const [panel,setPanel]=useState<'cart'|'recent'|null>(null)
  const {categories,products,live}=catalog
  const parents=categories.filter(c=>!c.parent_id)
  const [view,raw='']=route.split('/').slice(1)
  const value=(()=>{try{return decodeURIComponent(raw)}catch{return raw}})()
  const category=categories.find(c=>c.id===value)
  const product=view==='product'?products.find(p=>p.id===value):undefined
  useEffect(()=>{
    const controller=new AbortController()
    readCatalog(controller.signal).then(([categories,products])=>setCatalog({categories,products,live:true})).catch(()=>{})
    return ()=>controller.abort()
  },[catalogRevision])
  useEffect(()=>{
    const changed=()=>{setRoute(location.hash.slice(1)||'/');setMega(false);setPanel(null);setInside('');setPage(1);window.scrollTo(0,0)}
    window.addEventListener('hashchange',changed)
    return ()=>window.removeEventListener('hashchange',changed)
  },[])
  const productId=product?.id
  useEffect(()=>{
    if(productId) setRecent(previous=>[productId,...previous.filter(id=>id!==productId)].slice(0,12))
  },[productId])
  const search=(text:string)=>{const term=text.trim();if(term)location.hash=`/search/${encodeURIComponent(term)}`}
  const moveSlide=(amount:number)=>setSlide((slide+amount+slides.length)%slides.length)
  const moveRoll=(amount:number)=>setRoll((roll+amount+products.length)%Math.max(1,products.length))
  const active=slides[slide]
  const sale=products.filter(p=>p.status===4)
  const fresh=products.filter(p=>p.status===9)
  const find=(id:string)=>products.find(p=>p.id===id)
  const items=products.filter(p=>{
    if(view==='category'){
      if(!category)return false
      if(category.id==='10000000'&&p.status!==4&&p.category_id.slice(0,2)!=='10')return false
      if(category.id!=='10000000'&&p.category_id!==category.id&&!categories.some(c=>c.id===p.category_id&&c.parent_id===category.id))return false
    }
    if(view==='collection'&&value==='sale'&&p.status!==4)return false
    if(view==='collection'&&value==='new'&&p.status!==9)return false
    if(view==='saved'&&!saved.includes(p.id))return false
    const term=view==='search'?value:inside
    return `${p.name} ${p.summary} ${categories.find(c=>c.id===p.category_id)?.name??''} ${parents.find(c=>c.id.slice(0,2)===p.category_id.slice(0,2))?.name??''}`.toLowerCase().includes(term.trim().toLowerCase())
  })
  items.sort((a,b)=>sort==='high'?b.price-a.price:sort==='low'?a.price-b.price:sort==='name'?a.name.localeCompare(b.name,'ko'):sort==='model'?a.id.localeCompare(b.id):0)
  const cartTotal=cart.reduce((sum,row)=>sum+row.quantity,0)
  const getTestItem=(row:CartLine):TestItem[]=>{
    const p=find(row.productId)
    const opt=p?.product_options.find(o=>o.id===row.optionId)
    if(!p || (row.optionId!==null&&!opt) || (row.optionId===null&&p.product_options.length>0) || row.quantity<=0 || row.quantity>(opt?.stock??p.stock))return []
    return [{...row,name:p.name,optionName:opt?.name,unitPrice:opt?.price??p.price}]
  }
  const testItems=cart.flatMap(getTestItem)
  const directItems=directLine?getTestItem(directLine):[]
  const directBack=directLine?productLink(directLine.productId):'#/'
  const buyNow=(productId:string,optionId:number|null,quantity:number)=>{
    setDirectLine({productId,optionId,quantity})
    location.hash='/buy'
  }
  const completeTest=(ordered:TestItem[])=>setCart(old=>old.flatMap(row=>{
    const purchased=ordered.find(item=>sameLine(item,row))
    const quantity=row.quantity-(purchased?.quantity??0)
    return quantity>0?[{...row,quantity}]:[]
  }))
  const add=(p:Product,optionId:number|null,quantity:number)=>{
    const stock=optionId===null?p.stock:p.product_options.find(o=>o.id===optionId)?.stock??0
    setCart(old=>{
      const line=old.find(x=>x.productId===p.id&&x.optionId===optionId)
      return line?old.map(x=>x===line?{...x,quantity:Math.min(stock,x.quantity+quantity)}:x):[...old,{productId:p.id,optionId,quantity:Math.min(stock,quantity)}]
    })
    setPanel('cart')
  }
  const listingTitle=view==='search'?`“${value}” 검색 결과`:view==='category'?category?.name??'카테고리 없음':view==='saved'?'찜바구니':promos.find(([key])=>key===value)?.[1]??'컬렉션'
  const top=()=>window.scrollTo(0,0)
  function cartItems() {
    if(!cart.length)return <p className="py-6 text-sm text-slate-600">장바구니가 비어 있습니다.</p>
    return <div className="grid gap-2">{cart.map(row=>{
      const p=find(row.productId); if(!p)return null
      const opt=p.product_options.find(o=>o.id===row.optionId)
      return <div key={`${row.productId}-${row.optionId}`} className="flex flex-wrap items-center gap-3 border-b border-slate-200 py-2 text-sm"><Photo src={p.image} alt="" className="size-14"/><a className="min-w-0 flex-1 font-semibold" href={productLink(p.id)}>{p.name}{opt&&<span className="block font-normal">{opt.name}</span>}</a><span>{row.quantity}개 · {won((opt?.price??p.price)*row.quantity)}</span><button className="min-h-11 px-3 underline" onClick={()=>setCart(old=>old.filter(x=>x!==row))}>삭제</button></div>
    })}</div>
  }
  return <div className="min-h-screen bg-[#fdfcf9] pb-14 text-ink">
    <div className="border-b border-[#e2e7ee] bg-mist"><div className={`${shell} flex min-h-10 flex-wrap items-center justify-between gap-x-4 text-sm`}><span className="py-2">{shopName} 온라인 스토어</span><div className="flex flex-wrap gap-x-4">{session?<a href="#/account" className="inline-flex min-h-11 items-center">마이페이지</a>:<><a href="#/login" className="inline-flex min-h-11 items-center">로그인</a><a href="#/join" className="inline-flex min-h-11 items-center">회원가입</a><a href="#/guest-orders" className="inline-flex min-h-11 items-center">비회원 주문조회</a></>}{admin&&session&&<a href="#/admin" className="inline-flex min-h-11 items-center font-semibold">관리자</a>}<a href="#/saved" className="inline-flex min-h-11 items-center">찜바구니</a><a href="#/cart" className="inline-flex min-h-11 items-center gap-1.5"><Icon name="bag" size={16}/>장바구니{cartTotal>0&&` (${cartTotal})`}</a></div></div></div>
    <header className="bg-white">
      <div className={`${shell} grid items-center gap-5 py-5 md:min-h-[134px] md:grid-cols-[1fr_auto_1fr] md:gap-7`}>
        <div className="order-2 md:order-1"><p className="mb-2 hidden text-sm font-semibold md:block">오래도록 간직할 빛</p>
          <form onSubmit={e=>{e.preventDefault();search(query)}} className="flex max-w-[265px] border-b border-[#a7afba]"><input aria-label="상품 검색" placeholder="어떤 주얼리를 찾으시나요?" value={query} onChange={e=>setQuery(e.target.value)} className="min-h-11 w-full min-w-0 px-1 text-sm placeholder:text-slate-600"/><button className="grid size-11 shrink-0 place-items-center" aria-label="검색"><Icon name="search"/></button></form>
        </div>
        <div className="order-1 justify-self-center md:order-2"><Brand wordmark/></div>
        {products.length>0&&<div className="hidden items-center justify-end gap-3 md:order-3 md:flex"><Arrow direction="left" onClick={()=>moveRoll(-1)}/><a href={productLink(products[roll%products.length].id)} className="flex items-center gap-3"><Photo src={products[roll%products.length].image} alt="" className="size-14 [clip-path:polygon(17%_0,83%_0,100%_17%,100%_83%,83%_100%,17%_100%,0_83%,0_17%)]"/><span className="hidden max-w-28 text-sm font-semibold xl:block">{products[roll%products.length].name}</span></a><Arrow direction="right" onClick={()=>moveRoll(1)}/></div>}
      </div>
      <div className="relative bg-navy text-white [background-image:radial-gradient(ellipse_at_center,#ffffff13_1px,transparent_2px)] [background-size:12px_12px]">
        <div className={`${shell} relative`}>
          <nav aria-label="상품 카테고리" className="flex min-h-15 items-center gap-4 border-b border-white/20 lg:gap-6">
            <button className="flex min-h-11 shrink-0 items-center gap-2 text-sm font-bold tracking-wide" aria-expanded={mega} aria-controls="mega-menu" onClick={()=>setMega(!mega)}><Icon name={mega?'close':'menu'} size={17}/>ALL CATEGORY</button>
            <div className="hidden flex-1 flex-wrap items-center justify-between gap-x-3 border-l border-white/25 pl-5 lg:flex">{parents.map(c=><a key={c.id} href={categoryLink(c.id)} className="inline-flex min-h-11 items-center text-sm font-medium hover:underline">{c.name}</a>)}</div>
          </nav>
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-1"><div className="flex flex-wrap items-center gap-x-3 font-editorial text-base font-semibold tracking-wide">{promos.map(([key,label],i)=><span key={key} className="flex items-center gap-3">{i>0&&<span aria-hidden="true" className="text-[#c6ab83]">/</span>}<a className="inline-flex min-h-11 items-center hover:underline" href={`#/collection/${key}`}>{label}</a></span>)}</div><div className="hidden items-center gap-3 text-sm md:flex"><strong className="font-editorial text-base tracking-wide text-[#e1c69f]">HIT KEYWORD</strong>{keywords.map((word,i)=><a key={word} className="inline-flex min-h-11 items-center hover:underline" href={`#/search/${encodeURIComponent(word)}`}><span className="mr-1 text-[#e1c69f]">{i+1}</span>{word}</a>)}</div></div>
          {mega&&<div id="mega-menu" onKeyDown={e=>{if(e.key==='Escape'){setMega(false);document.querySelector<HTMLButtonElement>('[aria-controls="mega-menu"]')?.focus()}}} className="absolute inset-x-5 top-15 z-20 grid max-h-[65vh] grid-cols-2 gap-x-5 gap-y-3 overflow-auto border border-slate-200 bg-white p-5 text-ink shadow-lg sm:grid-cols-3 lg:grid-cols-6">{parents.map(c=><div key={c.id}><a className="flex min-h-11 items-center border-b border-slate-300 text-sm font-bold" href={categoryLink(c.id)}>{c.name}</a>{categories.filter(child=>child.parent_id===c.id).map(child=><a className="flex min-h-11 items-center text-sm text-slate-600 hover:underline" key={child.id} href={categoryLink(child.id)}>{child.name}</a>)}</div>)}</div>}
        </div>
      </div>
    </header>
    <main>
      {!view&&<>
        <section aria-label="주얼리 컬렉션" className="relative isolate overflow-hidden bg-[#eae0d0]">
          <Photo src={active.image} alt="" eager className={slide===0?'absolute inset-0 -z-10 size-full object-[37%_center] sm:object-center':'absolute inset-y-0 left-0 -z-10 h-full w-full object-[center_52%] sm:w-[59%]'}/>
          <div className={`absolute inset-0 -z-10 ${slide===0?'bg-linear-to-l from-[#f2e9dbe8] via-[#f2e9db60] to-transparent sm:from-transparent sm:via-transparent':'bg-linear-to-l from-[#f2e9db] via-[#f2e9dbd9] to-[#f2e9db15]'}`}/>
          <div className={`${shell} flex min-h-[390px] items-center justify-end py-12 sm:min-h-[435px] lg:min-h-[min(39vw,540px)]`}>
            <div className="w-[64%] max-w-[466px] sm:w-[45%]"><p className="mb-4 text-xs font-bold tracking-[.19em] text-[#634a2b]">{active.label}</p><h1 className="font-editorial text-[clamp(3.3rem,7.5vw,7.4rem)] leading-[.77] font-medium tracking-[-.045em]">{active.lines[0]}<br/><em className="font-normal">{active.lines[1]}</em></h1><p className="mt-6 text-sm font-medium sm:text-base">{active.text}</p><a href={active.link} className="mt-5 inline-flex min-h-11 items-center gap-3 border-b border-ink text-sm font-semibold">컬렉션 보기 <Icon name="right" size={17}/></a></div>
          </div>
        </section>
        <div className={`${shell} relative z-10 -mt-5`}><div className="flex min-h-16 items-center justify-between gap-2 border border-[#e6e0d7] bg-white px-3 sm:px-5"><div className="flex items-center gap-3 sm:gap-5" aria-live="polite"><strong className="font-editorial text-2xl text-gold">0{slide+1}</strong><span className="h-4 w-px bg-slate-300"/><span className="font-editorial text-base font-bold tracking-wide sm:text-lg">{active.label}</span></div><div className="flex gap-1.5"><Arrow direction="left" onClick={()=>moveSlide(-1)}/><Arrow direction="right" onClick={()=>moveSlide(1)}/></div></div></div>
        {products.length>0&&<section aria-label="상품 롤링" className="mt-5 bg-navy py-4 text-white">
          <div className={`${shell} flex items-center gap-3 sm:gap-5`}><Arrow direction="left" onClick={()=>moveRoll(-1)}/><div className="grid min-w-0 flex-1 grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({length:Math.min(products.length,4)},(_,i)=>products[(roll+i)%products.length]).map((p,i)=><a href={productLink(p.id)} key={p.id} className={`${i>=2?'hidden lg:flex':'flex'} min-w-0 items-center gap-3`}><Photo src={p.image} alt="" className="size-12 shrink-0 [clip-path:polygon(17%_0,83%_0,100%_17%,100%_83%,83%_100%,17%_100%,0_83%,0_17%)] sm:size-[72px]"/><span className="hidden text-sm font-medium sm:block">{p.name}</span><span className="sr-only sm:hidden">{p.name}</span></a>)}</div><Arrow direction="right" onClick={()=>moveRoll(1)}/></div>
        </section>}
        <section className={`${shell} py-15 sm:py-19`}><Heading title="SPECIAL PRODUCTS" sub="엄선한 특별한 주얼리"/><div className="grid gap-4 sm:grid-cols-3 sm:items-center sm:gap-6">{[products[1],products[0],products[2]].filter(Boolean).map((p,i)=><a key={p.id} href={productLink(p.id)} className={`group relative isolate block overflow-hidden ${i===1?'aspect-[5/6]':'aspect-square'}`}><Photo src={p.image} alt="" className="absolute inset-0 -z-10 size-full transition-transform duration-500 group-hover:scale-105"/><div className="absolute inset-x-0 bottom-0 bg-[#0c2039eb] p-4 text-white"><span className="font-editorial text-base tracking-[.14em] text-[#e1c69f]">0{i+1} / EDITOR'S PICK</span><p className="text-sm font-semibold">{p.name}</p></div></a>)}</div></section>
        <section className="border-y border-[#e9dfcf] bg-[#f3eee5] py-12"><div className={`${shell} grid gap-6 md:grid-cols-2`}><div className="border border-[#d8c8ae] bg-[#fdfbf6] p-7"><Heading title="JEWELRY GUIDE" sub="주얼리를 오래 간직하는 방법"/><p className="text-center text-sm leading-7">착용 후에는 부드러운 천으로 닦아 주세요.<br/>습기가 적은 곳에 제품별로 따로 보관하는 것을 권장합니다.</p></div><div className="bg-navy p-7 text-center text-white"><p className="font-editorial text-4xl font-semibold tracking-wide">THE GIFT EDIT</p><p className="mt-3 text-sm">마음을 전하는 작은 선물</p><a className={`${button} mt-5 border-white`} href="#/category/04000000">기프트 컬렉션 <Icon name="right" size={16}/></a></div></div></section>
        <section className={`${shell} py-16`}><Heading title="SALE PRODUCTS" sub="특별한 가격으로 만나는 주얼리"/><Cards items={sale.slice(0,4)}/></section>
        {products.length>0&&<section className={`${shell} grid gap-5 pb-16 md:grid-cols-3`}>
          <div className="bg-navy p-5 text-white"><p className="mb-4 font-editorial text-3xl font-semibold">BEST PICKS</p><a href={productLink(products[feature%products.length].id)}><Photo src={products[feature%products.length].image} alt={products[feature%products.length].name} className="aspect-square w-full"/><p className="my-3 text-sm font-semibold">{products[feature%products.length].name}</p></a><div className="flex gap-2"><Arrow direction="left" onClick={()=>setFeature((feature-1+products.length)%products.length)}/><Arrow direction="right" onClick={()=>setFeature((feature+1)%products.length)}/></div></div>
          <div className="border border-[#e6e0d7] p-5"><p className="mb-4 font-editorial text-3xl font-semibold">MD'S CHOICE</p><a href={productLink((products[1]??products[0]).id)}><Photo src={(products[1]??products[0]).image} alt="" className="aspect-square w-full"/><p className="mt-3 text-sm font-semibold">{(products[1]??products[0]).name}</p><p className="text-sm font-bold text-[#1c4f95]">{won((products[1]??products[0]).price)}</p></a></div>
          <div className="border border-[#e6e0d7] p-5"><p className="mb-4 font-editorial text-3xl font-semibold">GOOD CHOICE</p>{products.slice(-3).map(p=><a key={p.id} href={productLink(p.id)} className="mb-4 flex items-center gap-3 border-b border-slate-200 pb-4"><Photo src={p.image} alt="" className="size-18 shrink-0"/><span className="text-sm font-semibold">{p.name}<strong className="mt-1 block text-[#1c4f95]">{won(p.price)}</strong></span></a>)}</div>
        </section>}
        <section className="bg-[#f4efe7] py-15"><div className={shell}><Heading title="HIT PRODUCTS" sub={`눈여겨볼 ${shopName} 컬렉션`}/><Cards items={products.slice(0,12)}/></div></section>
        <section className={`${shell} py-16`}><Heading title="NEW ARRIVAL" sub="새롭게 선보이는 주얼리"/><Cards items={fresh.slice(0,8)}/></section>
      </>}
      {['category','collection','search','saved'].includes(view)&&<section className={`${shell} py-10 sm:py-14`}>
        <a href="#/" className="inline-flex min-h-11 items-center text-sm underline">HOME</a>
        <Heading title={listingTitle} sub={`총 ${items.length}개의 상품이 있습니다.`}/>
        {category&&<div className="mb-6 grid grid-cols-2 gap-px border border-slate-200 bg-slate-200 sm:grid-cols-6">{[category.parent_id?categories.find(c=>c.id===category.parent_id):category,...categories.filter(c=>c.parent_id===(category.parent_id??category.id))].map((c,i)=>c&&<a key={c.id} href={categoryLink(c.id)} aria-current={c.id===category.id?'page':undefined} className={`grid min-h-11 place-items-center px-2 text-sm ${c.id===category.id?'bg-navy text-white':'bg-white'}`}>{i===0?'전체':c.name}</a>)}</div>}
        {view==='collection'&&value==='best'&&<p className="mb-4 text-center text-sm text-slate-600">현재는 추천 상품을 표시합니다. 월별 판매순위는 주문 기능 구축 후 제공됩니다.</p>}
        <div className="mb-6 flex flex-wrap justify-between gap-3 border-y border-slate-200 py-3"><div className="flex flex-wrap gap-1">{[['new','신제품'],['high','높은가격'],['low','낮은가격'],['name','이름순'],['model','모델별']].map(([key,label])=><button key={key} type="button" aria-pressed={sort===key} onClick={()=>{setSort(key);setPage(1)}} className={`min-h-11 px-3 text-sm ${sort===key?'bg-navy text-white':'bg-white'}`}>{label}</button>)}</div>{view!=='search'&&<input className={`${field} max-w-60`} aria-label="목록 내 검색" placeholder="목록 내 검색" value={inside} onChange={e=>{setInside(e.target.value);setPage(1)}}/>}</div>
        <Cards items={items.slice((page-1)*20,page*20)}/>
        {items.length>20&&<div className="mt-8 flex flex-wrap justify-center gap-2">{Array.from({length:Math.ceil(items.length/20)},(_,i)=><button className={`${button} ${page===i+1?'bg-navy text-white':''}`} key={i} aria-current={page===i+1?'page':undefined} onClick={()=>{setPage(i+1);top()}}>{i+1}</button>)}</div>}
      </section>}
      {view==='product'&&(product?<Detail key={product.id} product={product} category={categories.find(c=>c.id===product.category_id)} related={products.filter(p=>p.id!==product.id).slice(0,4)} saved={saved.includes(product.id)} toggleSaved={()=>setSaved(old=>old.includes(product.id)?old.filter(id=>id!==product.id):[...old,product.id])} add={(opt,n)=>add(product,opt,n)} buy={(opt,n)=>buyNow(product.id,opt,n)}/>:<p className={`${shell} py-22`}>상품을 찾을 수 없습니다. <a className="underline" href="#/">홈으로</a></p>)}
      {view==='cart'&&<section className={`${shell} py-12`}><Heading title="장바구니" sub="담은 상품은 현재 미리보기에서만 유지됩니다."/><OrderSteps current={0}/>{cartItems()}{testItems.length!==cart.length&&<p className="mt-4 text-sm text-red-700">주문할 수 없는 상품이나 수량이 있습니다. 해당 항목을 삭제한 후 다시 담아 주세요.</p>}<div className="mt-7 flex flex-wrap gap-3">{testItems.length>0&&testItems.length===cart.length&&<a href="#/checkout" className={`${button} bg-navy text-white`}>테스트 주문하기 <Icon name="right" size={17}/></a>}<a href="#/" className={button}>계속 쇼핑</a></div></section>}
      {view==='checkout'&&(session===undefined?<p role="status" className={`${shell} py-12`}>로그인 상태를 확인하는 중입니다…</p>:<TestCheckout key={session?.user.id??'guest'} items={testItems.length===cart.length?testItems:[]} guest={!session} onPaid={completeTest}/>)}
      {view==='buy'&&(value!=='guest'&&session===undefined&&directItems.length>0?<p role="status" className={`${shell} py-12`}>로그인 상태를 확인하는 중입니다…</p>:value==='guest'||session||!directItems.length?<TestCheckout key={value==='guest'?'guest':session?.user.id??'direct'} items={directItems} directBack={directBack} guest={value==='guest'||!session}/>:<PurchaseChoice item={directItems[0]} back={directBack}/>)}
      {(view==='login'||view==='join'||view==='forgot'||view==='reset')&&<AuthPage key={route} mode={view} recovery={recovery} returnToPurchase={view==='login'&&value==='buy'&&Boolean(directLine)}/>}
      {view==='account'&&<AccountPage key={session?.user.id} session={session} admin={admin}/>}
      {view==='admin'&&(value==='orders'
        ?<OrdersPage key={session?.user.id} session={session} admin={admin} manage onStockChange={()=>setCatalogRevision(n=>n+1)}/>
        :value==='members'||value==='points'
          ?<AdminPage key={`${session?.user.id}:${value}`} session={session} admin={admin} pointsOnly={value==='points'}/>
          :<StoreAdmin key={`${session?.user.id}:${value}`} session={session} admin={admin} section={value} onCatalogChange={()=>setCatalogRevision(n=>n+1)}/>)}
      {view==='orders'&&<OrdersPage key={session?.user.id} session={session}/>}
      {view==='guest-orders'&&<GuestOrdersPage/>}
      {view&&!['category','collection','search','saved','product','cart','checkout','buy','login','join','forgot','reset','account','admin','orders','guest-orders'].includes(view)&&<p className={`${shell} py-22`}>페이지를 찾을 수 없습니다. <a className="underline" href="#/">홈으로</a></p>}
    </main>
    <footer className="bg-navy text-white"><div className={`${shell} flex flex-wrap items-center justify-between gap-6 py-9`}><Brand/><div className="text-sm leading-7"><p>매일의 순간을 빛나게 하는 주얼리</p><p className="text-[#e4d3bc]">{live?'Supabase 카탈로그':'샘플 카탈로그 · Supabase 스키마 적용 전 또는 연결 오류 시 표시'}</p></div><button className={`${button} border-white`} onClick={top}>TOP <Icon name="up" size={16}/></button></div></footer>
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30"><div className={`${shell} pointer-events-auto`}>
      {panel&&<section id="quick-panel" aria-label={panel==='cart'?'빠른 장바구니':'오늘 본 상품'} className="max-h-[55vh] overflow-auto border border-slate-300 bg-white p-4 shadow-lg"><div className="flex items-center justify-between"><strong>{panel==='cart'?`장바구니 (${cartTotal})`:'오늘 본 상품'}</strong><button aria-label="빠른 패널 닫기" className="grid size-11 place-items-center" onClick={()=>setPanel(null)}><Icon name="close"/></button></div>{panel==='cart'?<>{cartItems()}<a className={`${button} mt-3`} href="#/cart" onClick={()=>setPanel(null)}>장바구니 보기</a></>:recent.length?<div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{recent.map(id=>{const p=find(id);return p&&<a key={id} href={productLink(id)} onClick={()=>setPanel(null)} className="flex items-center gap-2 text-sm"><Photo src={p.image} alt="" className="size-12"/>{p.name}</a>})}</div>:<p className="py-5 text-sm">오늘 본 상품이 없습니다.</p>}</section>}
      <div className="flex min-h-12 items-center bg-[#243248] px-2 text-white sm:px-4"><button aria-expanded={panel==='cart'} aria-controls={panel==='cart'?'quick-panel':undefined} onClick={()=>setPanel(panel==='cart'?null:'cart')} className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm"><Icon name="bag" size={16}/>장바구니{cartTotal>0&&` (${cartTotal})`}<Icon name="up" size={14}/></button><button aria-expanded={panel==='recent'} aria-controls={panel==='recent'?'quick-panel':undefined} onClick={()=>setPanel(panel==='recent'?null:'recent')} className="inline-flex min-h-11 items-center gap-1.5 border-l border-white/20 px-2 text-sm"><Icon name="eye" size={16}/>오늘 본 상품<Icon name="up" size={14}/></button><button className="ml-auto inline-flex min-h-11 items-center gap-1 px-2 text-sm font-bold" onClick={top}>TOP<Icon name="up" size={16}/></button></div>
    </div></div>
  </div>
}
function PurchaseChoice({item,back}:{item:TestItem;back:string}) {
  const heading=useRef<HTMLHeadingElement>(null)
  useEffect(()=>{heading.current?.focus()},[])
  return <section className={`${shell} py-12`}>
    <div className="mx-auto max-w-xl border border-slate-200 bg-white p-5 sm:p-8">
      <p className="mb-2 text-sm font-semibold text-gold">바로 구매 · 테스트 모드</p>
      <h1 ref={heading} tabIndex={-1} className="text-3xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">구매 방법 선택</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">회원은 로그인 후, 비회원은 계정 없이 주문을 진행할 수 있습니다.</p>
      <div className="my-5 flex flex-wrap items-start justify-between gap-3 bg-mist p-4 text-sm">
        <div><p className="font-semibold">{item.name}</p><p className="mt-1 text-slate-600">{item.optionName?`${item.optionName} · `:''}{item.quantity}개</p></div>
        <strong>{won(item.quantity*item.unitPrice)}</strong>
      </div>
      <div className="grid gap-3 sm:grid-cols-2"><a href="#/login/buy" className={`${button} bg-navy text-white`}>회원 로그인</a><a href="#/buy/guest" className={button}>비회원 구매</a></div>
      <a href={back} className="mt-3 inline-flex min-h-11 items-center text-sm underline">상품으로 돌아가기</a>
    </div>
  </section>
}
function TestCheckout({items,onPaid,directBack,guest}:{items:TestItem[];onPaid?:(items:TestItem[])=>void;directBack?:string;guest:boolean}) {
  const [order,setOrder]=useState<TestOrder|null>(null)
  const [stage,setStage]=useState<'review'|'received'|'payment'>('review')
  const [outcome,setOutcome]=useState<PaymentResult|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const access=useRef<OrderAccess|null>(null)
  const lines=order?.items??items
  const subtotal=order?.subtotal??lines.reduce((sum,item)=>sum+item.unitPrice*item.quantity,0)
  const shipping=order?.shipping_fee??(subtotal>=50000||!lines.length?0:3000)
  const total=order?.total??subtotal+shipping
  useEffect(()=>{document.getElementById('test-checkout-title')?.focus()},[stage,outcome])
  async function receive(){
    if(busy||!items.length)return
    setBusy(true)
    setError('')
    try {
      access.current??={id:crypto.randomUUID(),guestKey:guest?crypto.randomUUID():null}
      const {data,error}=await createTestOrder(access.current,items)
      if(error||!data)throw error
      setOrder(data)
      setStage('received')
    } catch {
      setError('주문을 저장하지 못했습니다. 상품 옵션·재고와 Supabase 주문 설정을 확인한 뒤 다시 시도해 주세요.')
    } finally {setBusy(false)}
  }
  async function pay(result:PaymentResult){
    if(busy||!access.current||!order||outcome==='success')return
    setBusy(true)
    setError('')
    try {
      const {data,error}=await payTestOrder(access.current,result)
      if(error||!data)throw error
      if(data==='success')onPaid?.(order.items)
      setOutcome(data)
    } catch {
      setError('모의 결제 결과를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.')
    } finally {setBusy(false)}
  }
  const message=outcome==='success'?['모의 결제가 완료되었습니다.','실제 청구는 없으며, 이 단계에서는 배송·재고·포인트가 변경되지 않습니다.']:outcome==='failure'?['모의 결제가 실패했습니다.','주문은 유지됩니다. 다시 시도할 수 있습니다.']:['모의 결제가 취소되었습니다.','취소 상태가 테스트 주문에 기록되었습니다.']
  return <section className={`${shell} py-12`}>
    <div className="mb-6 flex flex-wrap items-center gap-3"><span className="bg-[#f3eee5] px-3 py-1 font-semibold text-gold">테스트 모드</span><h1 id="test-checkout-title" tabIndex={-1} className="text-3xl font-semibold focus-visible:outline-2 focus-visible:outline-offset-4">{stage==='review'?'테스트 주문하기':stage==='received'?'테스트 주문접수':'모의 결제'}</h1><span className="border border-slate-300 px-3 py-1 text-sm font-semibold">{guest?'비회원 구매':'회원 구매'}</span></div>
    <OrderSteps current={stage==='review'?1:stage==='received'?2:3} direct={Boolean(directBack)}/>
    <p className="mb-6 border-l-2 border-gold bg-[#f3eee5] p-4 text-sm leading-6">테스트 주문과 모의 결제 결과만 저장합니다. 카드 정보나 배송지 정보는 받지 않으며 실제 청구, 발송 또는 재고 차감은 없습니다.</p>
    {error&&<p role="alert" className="mb-5 border border-red-200 bg-white p-4 text-sm text-red-800">{error}</p>}
    {!lines.length?<div className="border border-slate-200 bg-white p-5"><p className="mb-4 text-sm">{directBack?'바로 구매할 상품이 없거나 재고가 변경되었습니다. 상품을 다시 선택해 주세요.':'테스트 주문을 진행할 수 없습니다. 장바구니 상품을 확인해 주세요.'}</p><a href={directBack??'#/cart'} className={button}>{directBack?(directBack==='#/'?'쇼핑 계속하기':'상품으로 돌아가기'):'장바구니로'}</a></div>:<div className="grid gap-5 md:grid-cols-[1fr_320px]">
      <div className="space-y-5">
        <div className="border border-slate-200 bg-white p-5"><h2 className="mb-2 font-semibold">주문 상품</h2><ul className="divide-y divide-slate-200">{lines.map(item=><li key={`${item.productId}-${item.optionId}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div><p className="font-semibold">{item.name}</p>{item.optionName&&<p className="text-slate-600">{item.optionName}</p>}</div><p>{item.quantity}개 · {won(item.unitPrice*item.quantity)}</p></li>)}</ul></div>
        <div className="border border-slate-200 bg-white p-5">
          {stage==='review'&&<><h2 className="font-semibold">테스트 배송 및 결제</h2><p className="mt-2 text-sm text-slate-600">예시 배송지: 테스트 배송지 (발송 없음) · 결제 방식: 샘플 카드 결제</p></>}
          {order&&<div className={`text-sm [overflow-wrap:anywhere] ${stage==='payment'?'mb-5 border-b border-slate-200 pb-4':''}`}>
            <h2 className="mb-2 font-semibold">테스트 주문 정보</h2>
            <p>주문번호: <strong>{order.id}</strong></p>
            {guest&&<><p className="mt-2">조회 코드: <strong>{access.current?.guestKey}</strong></p><p className="mt-2 text-slate-700">나중에 비회원 주문을 조회하려면 주문번호와 조회 코드를 안전하게 보관해 주세요.</p></>}
          </div>}
          {stage==='payment'&&!outcome&&<><h2 className="font-semibold">결제 결과를 선택해 주세요</h2><p className="mt-2 text-sm text-slate-600">실제 PG 호출 없이 선택한 결과를 재현합니다.</p><div className="mt-4 flex flex-wrap gap-2"><button disabled={busy} className={`${button} bg-navy text-white disabled:bg-slate-600`} onClick={()=>void pay('success')}>성공 테스트</button><button disabled={busy} className={button} onClick={()=>void pay('failure')}>실패 테스트</button><button disabled={busy} className={button} onClick={()=>void pay('cancelled')}>취소 테스트</button></div>{busy&&<p role="status" className="mt-2 text-sm">결과 저장 중…</p>}</>}
          {stage==='payment'&&outcome&&<div role="status"><h2 className="font-semibold">{message[0]}</h2><p className="mt-2 text-sm text-slate-600">{message[1]}</p>{outcome!=='success'&&<button className={`${button} mt-4 bg-navy text-white`} onClick={()=>setOutcome(null)}>다시 시도</button>}</div>}
        </div>
      </div>
      <aside className="self-start border border-slate-200 bg-mist p-5"><h2 className="mb-4 font-semibold">테스트 결제 금액</h2><dl className="space-y-3 text-sm"><div className="flex justify-between gap-3"><dt>상품 금액</dt><dd>{won(subtotal)}</dd></div><div className="flex justify-between gap-3"><dt>배송비</dt><dd>{shipping?won(shipping):'무료'}</dd></div><div className="flex items-baseline justify-between gap-3 border-t border-slate-300 pt-3"><dt className="font-semibold">결제 예정 금액</dt><dd className="text-xl font-bold">{won(total)}</dd></div></dl>
        <div className="mt-5 grid gap-2">
          {stage==='review'&&<button disabled={busy} className={`${button} bg-navy text-white disabled:bg-slate-600`} onClick={()=>void receive()}>{busy?'주문 저장 중…':'테스트 주문 접수'}</button>}
          {stage==='received'&&<button className={`${button} bg-navy text-white`} onClick={()=>setStage('payment')}>모의 결제 열기</button>}
          {order&&<a href={guest?'#/guest-orders':'#/orders'} className={button}>{guest?'비회원 주문조회':'내 주문내역'}</a>}
          {outcome==='success'?<a href="#/" className={`${button} bg-navy text-white`}>쇼핑 계속하기</a>:<a href={directBack??'#/cart'} className={button}>{directBack?'상품으로 돌아가기':'장바구니로 돌아가기'}</a>}
        </div>
      </aside>
    </div>}
  </section>
}
function Detail({product:p,category,related,saved,toggleSaved,add,buy}:{product:Product;category?:{id:string;name:string};related:Product[];saved:boolean;toggleSaved:()=>void;add:(id:number|null,n:number)=>void;buy:(id:number|null,n:number)=>void}) {
  const [selection,setSelection]=useState('')
  const [count,setCount]=useState(1)
  const [message,setMessage]=useState('')
  const opt=p.product_options.find(o=>String(o.id)===selection)
  const stock=opt?.stock??p.stock
  const ready=stock>0&&(!p.product_options.length||Boolean(opt))
  const canPurchase=ready&&count<=stock
  const price=opt?.price??p.price
  const tabs=[['description','상세설명'],['reviews','상품후기'],['inquiries','상품문의'],['policies','교환 및 반품/배송/결제']]
  useEffect(()=>{const old=document.title;document.title=`${p.name} | ${shopName}`;return()=>{document.title=old}},[p.name])
  return <section className={`${shell} py-10`}>
    <div className="flex items-center gap-2 text-sm"><a href="#/" className="inline-flex min-h-11 items-center underline">HOME</a>{category&&<> / <a href={categoryLink(category.id)} className="inline-flex min-h-11 items-center underline">{category.name}</a></>}</div>
    <h1 className="mt-3 text-3xl font-semibold">{p.name}</h1><p className="mt-2 border-b-2 border-navy pb-5 text-sm text-slate-600">{p.summary}</p>
    <div className="mt-7 grid gap-8 md:grid-cols-[.85fr_1fr] lg:gap-12"><div><Photo src={p.image} alt={p.name} eager className="aspect-square w-full"/><div className="mt-4 flex flex-wrap gap-2"><button className={button} aria-pressed={saved} onClick={toggleSaved}><Icon name="heart" size={17}/>{saved?'찜 해제':'찜하기'}</button><button className={button} onClick={async()=>{try{await navigator.clipboard.writeText(location.href);setMessage('상품 링크를 복사했습니다.')}catch{setMessage('주소창에서 상품 링크를 복사해 주세요.')}}}>링크 복사</button></div></div>
    <div><div className="bg-mist p-5">{percent(p)>0&&p.regular_price&&<div className="flex gap-3 text-sm"><del className="text-slate-600">{won(p.regular_price)}</del><strong className="text-red-700">{percent(p)}% 할인</strong></div>}<p className="text-3xl font-bold">{won(p.price)}</p>{p.points>0&&<p className="mt-2 text-sm">구매 적립 {p.points.toLocaleString('ko-KR')}점</p>}</div>
      <p className="my-4 text-sm">브랜드 <strong className="ml-4">{p.brand==='가가몰'?shopName:p.brand||'미표기'}</strong> <span className="ml-4">상품코드 {p.id}</span></p>
      {p.product_options.length>0&&<label className="block text-sm font-semibold">본품 옵션 선택<select className={`${field} mt-2`} value={selection} onChange={e=>{setSelection(e.target.value);setCount(1);setMessage('')}}><option value="">옵션을 선택하세요</option>{p.product_options.map(o=><option key={o.id} value={o.id} disabled={!o.stock}>{o.name} · {o.stock?won(o.price):'품절'}</option>)}</select></label>}
      <div className="my-4 flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-semibold">주문 수량{stock===0?' · 품절':''}</span><div className="flex items-center border border-slate-300"><button aria-label="수량 줄이기" disabled={!ready||count<=1} className="size-11 disabled:text-slate-500" onClick={()=>setCount(count-1)}>−</button><output className="min-w-8 text-center">{count}</output><button aria-label="수량 늘리기" disabled={!ready||count>=stock} className="size-11 disabled:text-slate-500" onClick={()=>setCount(count+1)}>+</button></div></div>
      <div className="flex items-center justify-between border-t border-slate-300 py-5 text-sm"><span>상품 총금액</span><strong className="text-xl">{canPurchase?won(count*price):'—'}</strong></div>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={`${button} bg-white px-2 disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-700`} disabled={!canPurchase} onClick={()=>{add(opt?.id??null,count);setMessage('장바구니를 열었습니다.')}}>장바구니 담기</button>
        <button type="button" className={`${button} bg-navy px-2 text-white disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-700`} disabled={!canPurchase} onClick={()=>buy(opt?.id??null,count)}>바로 구매하기</button>
      </div>
      <p role="status" className="mt-3 min-h-6 text-sm">{message||(!opt&&p.product_options.length>0?'구매하려면 먼저 옵션을 선택해 주세요.':ready&&!canPurchase?'재고에 맞게 수량을 줄여 주세요.':'')}</p></div></div>
    <div className="mt-10 grid grid-cols-2 gap-px border border-slate-200 bg-slate-200 sm:grid-cols-4">{tabs.map(([id,label])=><button key={id} className="min-h-11 bg-white px-2 text-sm font-semibold hover:bg-mist" onClick={()=>document.getElementById(id)?.focus()}>{label}</button>)}</div>
    <section id="description" tabIndex={-1} className="border-b border-slate-300 py-8"><h2 className="mb-3 text-xl font-bold">상세설명</h2><p>{p.summary}</p>{related.length>0&&<div className="mt-7"><h3 className="mb-4 font-semibold">함께 보는 주얼리</h3><Cards items={related}/></div>}</section>
    <section id="reviews" tabIndex={-1} className="border-b border-slate-300 py-8"><h2 className="mb-3 text-xl font-bold">상품후기</h2><p className="text-sm text-slate-600">후기는 주문 기능 구축 후 제공됩니다.</p></section>
    <section id="inquiries" tabIndex={-1} className="border-b border-slate-300 py-8"><h2 className="mb-3 text-xl font-bold">상품문의</h2><p className="text-sm text-slate-600">상품 문의 게시판은 후속 단계에서 제공됩니다.</p></section>
    <section id="policies" tabIndex={-1} className="py-8"><h2 className="mb-3 text-xl font-bold">교환 및 반품/배송/결제</h2><p className="text-sm text-slate-600">확정된 배송 및 결제 정책은 정식 오픈 전 안내합니다.</p></section>
  </section>
}
