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
  SUPABASE_URL: "",       // เช่น "https://xxxxxxxx.supabase.co"
  SUPABASE_ANON_KEY: "",  // anon public key (ไม่ใช่ service_role)
  PHONE_PRIMARY: "061-292-2444",
  PHONE_SECONDARY: "080-197-8999",
  LINE_OA_ID: ""          // เช่น "@tayaitour" ถ้ามี จะส่งข้อความเข้า LINE OA โดยตรง
};
