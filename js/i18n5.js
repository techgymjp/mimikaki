// pa ひと休み / re つづける / pv プライバシーポリシー / as 広告の設定 / rw 広告を見て割れる前に戻す / rx そのまま続ける / rc やり直した回数
const KEYS = ['pa', 're', 'pv', 'as', 'rw', 'rx', 'rc'];
const MORE = {
  ja: ['ひと休み', 'つづける', 'プライバシーポリシー', '広告の設定', '広告を見て、割れる前に戻す', 'このまま続ける', 'やり直し{n}回'],
  en: ['Taking a break', 'Resume', 'Privacy policy', 'Ad settings', 'Watch an ad to undo the break', 'Carry on', 'Undos: {n}'],
  es: ['Un descanso', 'Continuar', 'Política de privacidad', 'Ajustes de anuncios', 'Ver un anuncio y deshacer la rotura', 'Seguir así', 'Deshechos: {n}'],
  pt: ['Uma pausa', 'Continuar', 'Política de privacidade', 'Configurações de anúncios', 'Ver um anúncio e desfazer a quebra', 'Seguir assim', 'Desfeitos: {n}'],
  de: ['Kleine Pause', 'Weiter', 'Datenschutzerklärung', 'Werbeeinstellungen', 'Werbung ansehen, Bruch rückgängig machen', 'So weitermachen', 'Rückgängig: {n}'],
  fr: ['Petite pause', 'Reprendre', 'Politique de confidentialité', 'Paramètres des annonces', 'Voir une pub pour annuler la casse', 'Continuer ainsi', 'Annulations : {n}'],
  it: ['Una pausa', 'Riprendi', 'Informativa sulla privacy', 'Impostazioni annunci', 'Guarda un annuncio e annulla la rottura', 'Continua così', 'Annullamenti: {n}'],
  ko: ['잠시 쉬기', '계속하기', '개인정보처리방침', '광고 설정', '광고를 보고 부서지기 전으로', '그대로 계속', '되돌리기 {n}회'],
  'zh-Hant': ['休息一下', '繼續', '隱私權政策', '廣告設定', '觀看廣告，回到碎裂之前', '就這樣繼續', '重來 {n} 次'],
  id: ['Istirahat sejenak', 'Lanjutkan', 'Kebijakan privasi', 'Setelan iklan', 'Tonton iklan, kembali ke sebelum pecah', 'Lanjut saja', 'Diulang: {n}'],
  ru: ['Перерыв', 'Продолжить', 'Политика конфиденциальности', 'Настройки рекламы', 'Посмотреть рекламу и отменить поломку', 'Играть дальше', 'Отмен: {n}'],
  vi: ['Nghỉ một chút', 'Tiếp tục', 'Chính sách quyền riêng tư', 'Cài đặt quảng cáo', 'Xem quảng cáo để quay lại trước khi vỡ', 'Cứ tiếp tục', 'Làm lại: {n} lần'],
  tr: ['Kısa bir mola', 'Devam et', 'Gizlilik politikası', 'Reklam ayarları', 'Reklam izle, kırılmadan önceye dön', 'Böyle devam et', 'Geri alma: {n}'],
  th: ['พักสักครู่', 'เล่นต่อ', 'นโยบายความเป็นส่วนตัว', 'การตั้งค่าโฆษณา', 'ดูโฆษณาเพื่อย้อนไปก่อนแตก', 'เล่นต่อแบบนี้', 'ย้อนกลับ {n} ครั้ง'],
  ar: ['استراحة قصيرة', 'متابعة', 'سياسة الخصوصية', 'إعدادات الإعلانات', 'شاهد إعلانًا للعودة إلى ما قبل الكسر', 'المتابعة هكذا', 'مرات التراجع: {n}'],
  hi: ['थोड़ा विराम', 'जारी रखें', 'गोपनीयता नीति', 'विज्ञापन सेटिंग', 'विज्ञापन देखें, टूटने से पहले लौटें', 'ऐसे ही जारी रखें', 'वापसी: {n} बार'],
  bn: ['একটু বিরতি', 'চালিয়ে যান', 'গোপনীয়তা নীতি', 'বিজ্ঞাপন সেটিংস', 'বিজ্ঞাপন দেখে ভাঙার আগে ফিরুন', 'এভাবেই চলুক', 'ফেরানো: {n} বার'],
  ur: ['تھوڑا وقفہ', 'جاری رکھیں', 'رازداری کی پالیسی', 'اشتہار کی ترتیبات', 'اشتہار دیکھ کر ٹوٹنے سے پہلے پر لوٹیں', 'یونہی جاری رکھیں', 'واپسی: {n} بار'],
  sw: ['Mapumziko mafupi', 'Endelea', 'Sera ya faragha', 'Mipangilio ya matangazo', 'Tazama tangazo urudi kabla ya kuvunjika', 'Endelea hivi', 'Marudio: {n}'],
  ta: ['சிறிய இடைவேளை', 'தொடரவும்', 'தனியுரிமைக் கொள்கை', 'விளம்பர அமைப்புகள்', 'விளம்பரம் பார்த்து உடைவதற்கு முன் திரும்பு', 'இப்படியே தொடர்', 'மீட்டது: {n} முறை'],
};
export function addMore(TEXT) { for (const l in MORE) MORE[l].forEach((v, i) => { TEXT[l][KEYS[i]] = v; }); }
