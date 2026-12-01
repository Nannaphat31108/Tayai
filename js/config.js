/*
 * ตั้งค่าระบบจอง
 *
 * ถ้ายังไม่ใส่ SUPABASE_URL / SUPABASE_ANON_KEY ระบบจองยังใช้งานได้:
 * - การจองจะถูกบันทึกในเครื่องลูกค้า (localStorage) และ
 * - ลูกค้ากดส่งรายละเอียดทาง LINE / โทรยืนยันได้ทันที
 *
 * ถ้าต้องการให้การจองเข้าฐานข้อมูลกลาง และดูได้ที่หน้า admin.html
 * ให้สร้างตารางด้วย supabase/schema.sql แล้วใส่ค่าด้านล่าง (ดู README.md)
 */
window.TAYAI_CONFIG = {
  SUPABASE_URL: "https://bgdjrviiqukpqbchefre.supabase.co",
  // anon public key — เปิดเผยได้ (สิทธิ์จำกัดด้วย RLS) ห้ามใส่ service_role
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJnZGpydmlpcXVrcHFiY2hlZnJlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2Mjc2MDQsImV4cCI6MjExMTIwMzYwNH0.B9ON-Hhcyc_ayzYRHF3nhOgPRDbfWxUh0dH-G7eWMDI",
  PHONE_PRIMARY: "061-292-2444",
  PHONE_SECONDARY: "080-197-8999",
  LINE_OA_ID: ""          // เช่น "@tayaitour" ถ้ามี จะส่งข้อความเข้า LINE OA โดยตรง
};
