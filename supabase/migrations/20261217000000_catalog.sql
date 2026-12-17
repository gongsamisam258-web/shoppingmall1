create table public.categories (
  id text primary key check (id ~ '^[0-9]{8}$'),
  parent_id text references public.categories(id),
  name text not null,
  position integer not null default 0,
  published boolean not null default false
);
create table public.products (
  id text primary key,
  category_id text not null references public.categories(id),
  name text not null,
  summary text not null default '',
  regular_price integer check (regular_price >= 0),
  price integer not null check (price >= 0),
  points integer not null default 0 check (points >= 0),
  stock integer not null default 0 check (stock >= 0),
  status integer not null default 0 check (status in (0, 4, 9)),
  image text not null,
  brand text not null default '',
  created_at timestamptz not null default now(),
  published boolean not null default false
);
create table public.product_options (
  id bigint generated always as identity primary key,
  product_id text not null references public.products(id) on delete cascade,
  name text not null,
  price integer not null check (price >= 0),
  stock integer not null default 0 check (stock >= 0),
  unique (product_id, name)
);
create index on public.products (category_id);
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_options enable row level security;
revoke all on public.categories, public.products, public.product_options from anon, authenticated;
grant select on public.categories, public.products, public.product_options to anon, authenticated;
create policy "Public categories" on public.categories for select to anon, authenticated
  using (published);
create policy "Public products" on public.products for select to anon, authenticated
  using (published and exists (select 1 from public.categories where categories.id = products.category_id));
create policy "Public variant options" on public.product_options for select to anon, authenticated
  using (exists (select 1 from public.products where products.id = product_options.product_id));

insert into public.categories (id,name,position,published) values
 ('01000000','다이아몬드',1,true),('02000000','목걸이',2,true),('03000000','귀걸이',3,true),
 ('04000000','세트',4,true),('05000000','반지',5,true),('06000000','커플링',6,true),
 ('07000000','팔찌',7,true),('08000000','발찌',8,true),('09000000','인기기획전',9,true),('10000000','세일',10,true);
insert into public.categories (id,parent_id,name,position,published)
select left(c.id,2) || '0' || o.n || '0000', c.id, o.label, o.n, true
from public.categories c
cross join (values (1,'클래식'),(2,'데일리'),(3,'시그니처'),(4,'기프트'),(5,'프리미엄')) o(n,label)
where c.parent_id is null;
-- Sample catalog for first-stage development. Replace before opening the shop.
insert into public.products (id, category_id, name, summary, regular_price, price, points, stock, status, image, brand, published) values
 ('GG-01','01010000','루미에르 솔리테어 링','고요한 빛을 담은 클래식 솔리테어 디자인.',328000,289000,1000,8,4,'/jewelry/1.webp','가가몰',true),
 ('GG-02','02020000','미엘 진주 네크리스','섬세한 골드 체인 위에 내려앉은 진주 한 알.',168000,148000,500,12,4,'/jewelry/2.webp','가가몰',true),
 ('GG-03','03030000','오로라 트위스트 이어링','부드러운 곡선에 담긴 매일의 반짝임.',128000,108000,500,9,4,'/jewelry/3.webp','가가몰',true),
 ('GG-04','07040000','셀린 골드 체인 브레이슬릿','손목을 가볍게 감싸는 골드 체인.',118000,99000,500,11,4,'/jewelry/4.webp','가가몰',true),
 ('GG-05','06010000','포에버 클래식 커플링','두 사람에게 오래 남을 간결한 실루엣.',null,368000,1000,4,9,'/jewelry/5.webp','가가몰',true),
 ('GG-06','03020000','벨르 펄 스터드','오래도록 사랑받는 클래식 펄 이어링.',null,78000,500,15,9,'/jewelry/6.webp','가가몰',true),
 ('GG-07','08030000','솔레일 참 앵클릿','걸음마다 작게 빛나는 골드 참.',null,89000,500,10,9,'/jewelry/7.webp','가가몰',true),
 ('GG-08','04040000','아델라 주얼리 기프트 세트','이어링과 네크리스로 완성하는 선물.',null,218000,1000,5,9,'/jewelry/8.webp','가가몰',true);
insert into public.product_options (product_id,name,price,stock) values
 ('GG-01','옐로 골드 · 11호',289000,3),('GG-01','옐로 골드 · 13호',289000,5),
 ('GG-02','옐로 골드 · 42cm',148000,7),('GG-02','옐로 골드 · 45cm',158000,5),
 ('GG-05','11호 + 17호',368000,2),('GG-05','13호 + 19호',368000,2);
