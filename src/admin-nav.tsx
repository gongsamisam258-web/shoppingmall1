export const adminSections = [
  ['products','상품 관리','상품 등록, 정보 수정 및 공개 설정'],
  ['categories','카테고리 관리','분류 등록과 정렬 및 공개 설정'],
  ['inventory','재고 관리','상품·옵션 수량과 품절 상태 확인'],
  ['prices','가격 관리','정가, 판매가 및 옵션가 수정'],
  ['members','회원관리','회원 등급과 관리자 권한 관리'],
  ['points','포인트 관리','회원 포인트 지급·차감 및 변경 내역 조회'],
  ['orders','주문·배송 관리','테스트 주문 조회, 운영 출고 승인 및 운송장 등록'],
] as const

export const adminAction = 'inline-flex min-h-11 items-center justify-center border border-navy bg-white px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-700'
export const adminPrimary = `${adminAction} bg-navy! text-white disabled:bg-slate-100! disabled:text-slate-700`
export const adminInput = 'mt-1 min-h-11 w-full min-w-0 border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2'
export const adminPanel = 'min-w-0 border border-slate-200 bg-white p-4 sm:p-6'
export const adminWrap = 'mx-auto w-full max-w-[1248px] px-5 py-10 sm:px-8 sm:py-14 lg:px-6'

export function AdminNav({current}:{current:string}) {
  return <nav aria-label="관리자 메뉴" className="mb-6 flex flex-wrap gap-2">
    {([['','관리 홈'],...adminSections] as const).map(([id,label])=><a key={id} href={id?`#/admin/${id}`:'#/admin'} className={id===current?adminPrimary:adminAction} aria-current={id===current?'page':undefined}>{label}</a>)}
  </nav>
}
