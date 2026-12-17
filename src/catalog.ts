import { projectId, publicAnonKey } from '../utils/supabase/info'

export type Category = {id:string; parent_id:string|null; name:string; position:number}
export type Option = {id:number; name:string; price:number; stock:number}
export type Product = {id:string; category_id:string; name:string; summary:string; regular_price:number|null; price:number; points:number; stock:number; status:number; image:string; brand:string; product_options:Option[]}
export const mainNames = ['다이아몬드','목걸이','귀걸이','세트','반지','커플링','팔찌','발찌','인기기획전','세일']
const base = mainNames.map((name,i)=>({id:`${String(i+1).padStart(2,'0')}000000`,parent_id:null,name,position:i+1}))
export const sampleCategories:Category[] = [...base,...base.flatMap(c=>['클래식','데일리','시그니처','기프트','프리미엄'].map((name,i)=>({id:`${c.id.slice(0,2)}0${i+1}0000`,parent_id:c.id,name,position:i+1})))]
const sampleRows = [
  ['01010000','루미에르 솔리테어 링','고요한 빛을 담은 클래식 솔리테어 디자인.',328000,289000,1000,8],
  ['02020000','미엘 진주 네크리스','섬세한 골드 체인 위에 내려앉은 진주 한 알.',168000,148000,500,12],
  ['03030000','오로라 트위스트 이어링','부드러운 곡선에 담긴 매일의 반짝임.',128000,108000,500,9],
  ['07040000','셀린 골드 체인 브레이슬릿','손목을 가볍게 감싸는 골드 체인.',118000,99000,500,11],
  ['06010000','포에버 클래식 커플링','두 사람에게 오래 남을 간결한 실루엣.',null,368000,1000,4],
  ['03020000','벨르 펄 스터드','오래도록 사랑받는 클래식 펄 이어링.',null,78000,500,15],
  ['08030000','솔레일 참 앵클릿','걸음마다 작게 빛나는 골드 참.',null,89000,500,10],
  ['04040000','아델라 주얼리 기프트 세트','이어링과 네크리스로 완성하는 선물.',null,218000,1000,5],
] as const
const sampleOptions:Record<number,Option[]> = {
  0:[{id:1,name:'옐로 골드 · 11호',price:289000,stock:3},{id:2,name:'옐로 골드 · 13호',price:289000,stock:5}],
  1:[{id:3,name:'옐로 골드 · 42cm',price:148000,stock:7},{id:4,name:'옐로 골드 · 45cm',price:158000,stock:5}],
  4:[{id:5,name:'11호 + 17호',price:368000,stock:2},{id:6,name:'13호 + 19호',price:368000,stock:2}],
}
export const sampleProducts:Product[] = sampleRows.map(([category_id,name,summary,regular_price,price,points,stock],i)=>({
  id:`GG-0${i+1}`,category_id,name,summary,regular_price,price,points,stock,status:i<4?4:9,image:`/jewelry/${i+1}.webp`,brand:'가가몰',product_options:sampleOptions[i]??[],
}))
export async function readCatalog(signal:AbortSignal) {
  async function read<T>(path:string):Promise<T[]> {
    const response = await fetch(`https://${projectId}.supabase.co/rest/v1/${path}`,{signal,headers:{apikey:publicAnonKey,Authorization:`Bearer ${publicAnonKey}`}})
    if(!response.ok) throw new Error(`카탈로그를 불러오지 못했습니다 (${response.status}).`)
    return response.json()
  }
  const [categories,products]=await Promise.all([
    read<Category>('categories?select=id,parent_id,name,position&order=position.asc,id.asc'),
    read<Product>('products?select=id,category_id,name,summary,regular_price,price,points,stock,status,image,brand,product_options(id,name,price,stock)&order=created_at.desc,id.asc'),
  ])
  return [categories,products.map(product=>product.product_options.length?{
    ...product,stock:product.product_options.reduce((sum,option)=>sum+option.stock,0),
  }:product)] as const
}
