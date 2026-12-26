import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
export const languages = { en: 'English', si: 'සිංහල', ta: 'தமிழ்' }
const rows = [
  ['Private samples', 'පෞද්ගලික උදාහරණ', 'தனிப்பட்ட மாதிரிகள்'],
  [
    'Fictional examples. Only you can see them. Donations are disabled.',
    'මනඃකල්පිත උදාහරණ. ඔබට පමණක් දැකිය හැකිය. පරිත්‍යාග අක්‍රිය කර ඇත.',
    'கற்பனை எடுத்துக்காட்டுகள். உங்களுக்கு மட்டுமே தெரியும். நன்கொடைகள் முடக்கப்பட்டுள்ளன.',
  ],
  ['Home', 'මුල් පිටුව', 'முகப்பு'],
  ['Explore needs', 'අවශ්‍යතා සොයන්න', 'தேவைகளை ஆராயுங்கள்'],
  ['Organizations', 'සංවිධාන', 'நிறுவனங்கள்'],
  ['How it works', 'ක්‍රියා කරන ආකාරය', 'செயல்முறை'],
  ['Sign in', 'පිවිසෙන්න', 'உள்நுழைக'],
  ['Post a need', 'අවශ්‍යතාවක් පළ කරන්න', 'தேவையைப் பதிவிடுக'],
  ['Community support in Sri Lanka', 'ශ්‍රී ලංකාවේ ප්‍රජා සහාය', 'இலங்கையில் சமூக ஆதரவு'],
  ['Give where it', 'වැඩියෙන්ම අවශ්‍ය', 'தேவையான இடத்தில்'],
  ['matters most.', 'තැනට දෙන්න.', 'உதவுங்கள்.'],
  [
    'Connect with verified needs across Sri Lanka. Give goods, share your skills, or volunteer your time.',
    'ශ්‍රී ලංකාව පුරා තහවුරු කළ අවශ්‍යතා සොයා ගන්න. භාණ්ඩ, කුසලතා හෝ කාලය ලබා දෙන්න.',
    'இலங்கை முழுவதும் சரிபார்க்கப்பட்ட தேவைகளுக்கு பொருட்கள், திறன்கள் அல்லது நேரத்தை வழங்குங்கள்.',
  ],
  ['Search needs, keywords…', 'අවශ්‍යතා සොයන්න…', 'தேவைகளைத் தேடுக…'],
  ['All districts', 'සියලු දිස්ත්‍රික්ක', 'அனைத்து மாவட்டங்களும்'],
  ['Search', 'සොයන්න', 'தேடுக'],
  ['Verified needs', 'තහවුරු කළ අවශ්‍යතා', 'சரிபார்க்கப்பட்ட தேவைகள்'],
  ['View all needs', 'සියල්ල බලන්න', 'அனைத்தையும் காண்க'],
  ['All needs', 'සියලු අවශ්‍යතා', 'அனைத்தும்'],
  ['Education', 'අධ්‍යාපනය', 'கல்வி'],
  ['Healthcare', 'සෞඛ්‍යය', 'சுகாதாரம்'],
  ['Community', 'ප්‍රජාව', 'சமூகம்'],
  ['Environment', 'පරිසරය', 'சுற்றுச்சூழல்'],
  ['Food & essentials', 'ආහාර සහ අත්‍යවශ්‍ය ද්‍රව්‍ය', 'உணவு மற்றும் அத்தியாவசியங்கள்'],
  ['Animal welfare', 'සත්ත්ව සුබසාධනය', 'விலங்கு நலம்'],
  ['Verified', 'තහවුරු කළ', 'சரிபார்க்கப்பட்டது'],
  ['Goods', 'භාණ්ඩ', 'பொருட்கள்'],
  ['Services', 'සේවා', 'சேவைகள்'],
  ['Volunteering', 'ස්වේච්ඡා සේවය', 'தன்னார்வம்'],
  ['Dashboard', 'පාලක පුවරුව', 'கட்டுப்பாட்டகம்'],
  ['Save', 'සුරකින්න', 'சேமி'],
  ['Settings', 'සැකසුම්', 'அமைப்புகள்'],
  ['Sign out', 'ඉවත් වන්න', 'வெளியேறு'],
  ['Saved', 'සුරැකි', 'சேமித்தவை'],
  ['Notifications', 'දැනුම්දීම්', 'அறிவிப்புகள்'],
  ['Contributions', 'දායකත්ව', 'பங்களிப்புகள்'],
  ['Verification', 'සත්‍යාපනය', 'சரிபார்ப்பு'],
  ['My requests', 'මගේ ඉල්ලීම්', 'எனது கோரிக்கைகள்'],
  ['Incoming', 'ලැබෙන', 'வருபவை'],
  ['Filters', 'පෙරහන්', 'வடிகட்டிகள்'],
  ['Previous', 'පෙර', 'முந்தைய'],
  ['Next', 'ඊළඟ', 'அடுத்து'],
  ['Cancel', 'අවලංගු කරන්න', 'ரத்து செய்க'],
  ['Help', 'උදව්', 'உதவி'],
  ['About', 'අප ගැන', 'எங்களைப் பற்றி'],
  ['Contact', 'සම්බන්ධ වන්න', 'தொடர்பு'],
  ['Privacy', 'පෞද්ගලිකත්වය', 'தனியுரிமை'],
  ['Terms', 'කොන්දේසි', 'விதிமுறைகள்'],
  ['Trust and safety', 'විශ්වාසය සහ ආරක්ෂාව', 'நம்பிக்கை மற்றும் பாதுகாப்பு'],
]
const dict = (n: number) => Object.fromEntries(rows.map((row) => [row[0], row[n]]))
void i18n.use(initReactI18next).init({
  lng: import.meta.env.SSR ? 'en' : localStorage.getItem('language') || 'en',
  fallbackLng: 'en',
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  resources: { en: { translation: dict(0) }, si: { translation: dict(1) }, ta: { translation: dict(2) } },
})
export function language(code: string) {
  if (code in languages) {
    localStorage.setItem('language', code)
    void i18n.changeLanguage(code)
    document.documentElement.lang = code
  }
}
if (typeof document !== 'undefined') language(i18n.language)
export const t = (key: string) => i18n.t(key)
export default i18n
