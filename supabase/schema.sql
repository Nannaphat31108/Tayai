-- ตายายพาทัวร์ : ตารางการจอง
-- ทุกอย่างขึ้นต้นด้วย tayai_ เพื่อแยกจากแอปอื่นที่อยู่ในโปรเจกต์ Supabase เดียวกัน
-- รันไฟล์นี้ใน Supabase > SQL Editor (รันซ้ำได้)

create table if not exists public.tayai_bookings (
  id            bigint generated always as identity primary key,
  code          text not null unique,
  created_at    timestamptz not null default now(),
  status        text not null default 'pending'
                check (status in ('pending','confirmed','completed','cancelled')),
  start_date    date not null,
  end_date      date not null,
  pickup_time   time,
  trip_type     text not null,
  pickup_area   text not null,
  pickup_place  text,
  destination   text not null,
  bus_type      text not null check (bus_type in ('vip','fan','charter')),
  passengers    int check (passengers between 1 and 2000),
  buses         int not null default 1 check (buses between 1 and 50),
  extras        text[] not null default '{}',
  name          text not null check (char_length(name) <= 200),
  phone         text not null check (char_length(phone) <= 40),
  phone_digits  text not null,
  line_id       text,
  org           text,
  note          text check (char_length(note) <= 2000),
  admin_note    text,
  quoted_price  numeric(12,2),
  constraint tayai_end_after_start check (end_date >= start_date)
);
create index if not exists tayai_bookings_start_date_idx on public.tayai_bookings (start_date);

-- รายชื่อผู้ดูแลของตายายพาทัวร์ (เฉพาะ user ในตารางนี้ที่อ่าน/แก้การจองได้
-- ผู้ใช้คนอื่นที่ล็อกอินในโปรเจกต์เดียวกันจะมองไม่เห็นการจอง)
create table if not exists public.tayai_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.tayai_admins enable row level security;

create or replace function public.tayai_is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.tayai_admins where user_id = auth.uid()); $$;
revoke all on function public.tayai_is_admin() from public;
grant execute on function public.tayai_is_admin() to authenticated;

drop policy if exists "tayai admin sees self" on public.tayai_admins;
create policy "tayai admin sees self" on public.tayai_admins
  for select to authenticated using (user_id = auth.uid());

alter table public.tayai_bookings enable row level security;

-- ลูกค้า (anon) ส่งคำขอจองได้อย่างเดียว อ่าน/แก้ไม่ได้
drop policy if exists "tayai anon insert" on public.tayai_bookings;
create policy "tayai anon insert" on public.tayai_bookings
  for insert to anon, authenticated
  with check (status = 'pending' and admin_note is null and quoted_price is null);

drop policy if exists "tayai admin read" on public.tayai_bookings;
create policy "tayai admin read" on public.tayai_bookings
  for select to authenticated using (public.tayai_is_admin());

drop policy if exists "tayai admin update" on public.tayai_bookings;
create policy "tayai admin update" on public.tayai_bookings
  for update to authenticated using (public.tayai_is_admin()) with check (public.tayai_is_admin());

revoke all on public.tayai_bookings from anon;
grant insert on public.tayai_bookings to anon;
grant select, insert, update on public.tayai_bookings to authenticated;

-- ลูกค้าเช็กสถานะด้วย รหัสการจอง + เบอร์โทร (คืนเฉพาะข้อมูลที่จำเป็น)
create or replace function public.tayai_get_booking_status(p_code text, p_phone text)
returns table (status text, start_date date, end_date date, destination text, bus_type text, buses int)
language sql stable security definer set search_path = public
as $$
  select b.status, b.start_date, b.end_date, b.destination, b.bus_type, b.buses
  from public.tayai_bookings b
  where b.code = upper(trim(p_code))
    and b.phone_digits = regexp_replace(p_phone, '\D', '', 'g')
  limit 1;
$$;
revoke all on function public.tayai_get_booking_status(text, text) from public;
grant execute on function public.tayai_get_booking_status(text, text) to anon, authenticated;

-- เพิ่มผู้ดูแล: สร้าง user ใน Authentication > Users แล้วรัน
-- insert into public.tayai_admins (user_id) select id from auth.users where email = 'อีเมลผู้ดูแล';
