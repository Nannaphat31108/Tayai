-- ตายายพาทัวร์ : ตารางการจอง
-- รันไฟล์นี้ใน Supabase > SQL Editor

create table if not exists public.bookings (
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
  passengers    int,
  buses         int not null default 1 check (buses between 1 and 50),
  extras        text[] not null default '{}',
  name          text not null,
  phone         text not null,
  phone_digits  text not null,
  line_id       text,
  org           text,
  note          text,
  admin_note    text,
  quoted_price  numeric(12,2),
  constraint end_after_start check (end_date >= start_date)
);

create index if not exists bookings_start_date_idx on public.bookings (start_date);

alter table public.bookings enable row level security;

-- ลูกค้า (anon) ส่งคำขอจองได้อย่างเดียว อ่าน/แก้ไม่ได้
drop policy if exists "anon can insert bookings" on public.bookings;
create policy "anon can insert bookings" on public.bookings
  for insert to anon
  with check (status = 'pending' and admin_note is null and quoted_price is null);

-- ผู้ดูแล (ผู้ใช้ที่ล็อกอินผ่าน Supabase Auth) อ่านและแก้ไขได้
-- สร้างบัญชีผู้ดูแลได้ที่ Authentication > Users และปิด "Allow new users to sign up"
drop policy if exists "staff can read bookings" on public.bookings;
create policy "staff can read bookings" on public.bookings
  for select to authenticated using (true);

drop policy if exists "staff can update bookings" on public.bookings;
create policy "staff can update bookings" on public.bookings
  for update to authenticated using (true) with check (true);

-- ลูกค้าเช็กสถานะด้วย รหัสการจอง + เบอร์โทร (คืนเฉพาะข้อมูลที่จำเป็น)
create or replace function public.get_booking_status(p_code text, p_phone text)
returns table (status text, start_date date, end_date date, destination text, bus_type text, buses int)
language sql
security definer
set search_path = public
as $$
  select b.status, b.start_date, b.end_date, b.destination, b.bus_type, b.buses
  from public.bookings b
  where b.code = upper(trim(p_code))
    and b.phone_digits = regexp_replace(p_phone, '\D', '', 'g')
  limit 1;
$$;

revoke all on function public.get_booking_status(text, text) from public;
grant execute on function public.get_booking_status(text, text) to anon, authenticated;
