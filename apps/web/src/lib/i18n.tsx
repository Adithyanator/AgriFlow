import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Language = "en" | "hi" | "ml" | "ta";

export const LANGUAGES: { code: Language; label: string; native: string }[] = [
  { code: "en", label: "English", native: "English" },
  { code: "hi", label: "Hindi", native: "हिन्दी" },
  { code: "ml", label: "Malayalam", native: "മലയാളം" },
  { code: "ta", label: "Tamil", native: "தமிழ்" },
];

type Dict = Record<string, string>;

const translations: Record<Language, Dict> = {
  en: {},
  hi: {
    Workspace: "कार्यक्षेत्र",
    Operations: "संचालन",
    Assets: "मशीन व उपकरण",
    Business: "व्यापार व वित्त",
    Administration: "प्रशासन",
    Overview: "व्यापार सारांश",
    "Request Inbox": "अनुरोध इनबॉक्स",
    Farmers: "किसान सूची",
    Fields: "खेत विवरण",
    "Farmer Groups": "किसान समूह",
    Bookings: "बुकिंग प्रबंधन",
    AgriQueue: "कतार (AgriQueue)",
    Schedule: "कार्य समय-सारणी",
    "Operator Availability": "ऑपरेटर उपलब्धता",
    Disruptions: "बाधाएं",
    RainSync: "वर्षा जानकारी",
    "All Field Jobs": "सभी खेत कार्य",
    "Fuel Management": "ईंधन प्रबंधन",
    Fleet: "मशीन बेड़ा",
    Maintenance: "रखरखाव",
    Breakdowns: "खराबी रिपोर्ट",
    "Spare Parts Inventory": "स्पेयर पार्ट्स स्टॉक",
    "Tool Inventory": "औज़ार भंडार",
    "Finance & Billing": "वित्त व बिलिंग",
    Payroll: "वेतन प्रबंधन",
    "Subsidies & Loans": "सब्सिडी व ऋण",
    Reports: "रिपोर्ट्स",
    "User Management": "उपयोगकर्ता प्रबंधन",
    Settings: "सेटिंग्स",
    Notifications: "सूचनाएं",
    "My Profile": "मेरी प्रोफ़ाइल",
    "Search pages…": "पेज खोजें…",
    "Sign out": "लॉग आउट",
    "Welcome back": "वापसी पर स्वागत है",
    "Email address": "ईमेल पता",
    Password: "पासवर्ड",
    "Sign in": "लॉग इन करें",
    "Signing in…": "लॉग इन हो रहा है…",
    "Business Overview": "व्यापार सारांश",
    "Business reports": "व्यापार रिपोर्ट",
    "Selected period": "चयनित अवधि",
    Today: "आज",
    "7 days": "7 दिन",
    "30 days": "30 दिन",
    From: "कब से",
    Through: "कब तक",
    "Rental revenue": "किराया आय",
    Collected: "प्राप्त राशि",
    "Operating costs": "संचालन खर्च",
    "Completed jobs": "पूर्ण कार्य",
    "Monthly performance": "मासिक प्रदर्शन",
    "Attention needed now": "तुरंत ध्यान दें",
    "Current balances and operations": "वर्तमान बकाया और संचालन",
    Outstanding: "कुल बकाया",
    "Active bookings": "सक्रिय बुकिंग",
    Equipment: "कुल मशीनें",
    Available: "उपलब्ध",
    "In operation": "काम पर",
    Overdue: "बकाया समय-सीमा पार",
    "Service alerts": "सर्विस चेतावनी",
    "Overdue tools": "विलंबित औज़ार",
    "Low stock": "कम स्टॉक",
    "Current village balances": "गाँव अनुसार बकाया",
    "Receipts by method": "भुगतान माध्यम अनुसार राशि",
    "Machine contribution": "मशीन अनुसार योगदान",
    "Recent receipts": "हालिया रसीदें",
    "Operator Dashboard": "ऑपरेटर डैशबोर्ड",
    "Completed today": "आज पूर्ण कार्य",
    "Working hours today": "आज के कार्य घंटे",
    "Open assigned job": "नियुक्त कार्य खोलें",
    "View FieldProof": "फ़ील्डप्रूफ देखें",
    "Farmer Dashboard": "किसान डैशबोर्ड",
    "My Bookings": "मेरी बुकिंग",
    "My Fields": "मेरे खेत",
    "My Bills": "मेरे बिल",
    "My Payments": "मेरा भुगतान",
    "Digital Khata": "डिजिटल खाता",
    "Record cash or UPI receipt": "नकद या UPI रसीद दर्ज करें",
    "Print statement": "विवरण प्रिंट करें",
    "Mechanic Dashboard": "मैकेनिक डैशबोर्ड",
    "Booking Management": "बुकिंग प्रबंधन",
    "Equipment Fleet": "मशीन बेड़ा",
    "Search records": "रिकॉर्ड खोजें",
  },
  ml: {
    Workspace: "പ്രവർത്തന ഇടം",
    Operations: "പ്രവർത്തനങ്ങൾ",
    Assets: "യന്ത്രങ്ങളും ഉപകരണങ്ങളും",
    Business: "ബിസിനസ്സും ധനകാര്യവും",
    Administration: "ഭരണനിർവ്വഹണം",
    Overview: "ബിസിനസ് അവലോകനം",
    "Request Inbox": "അഭ്യർത്ഥന ഇൻബോക്സ്",
    Farmers: "കർഷകർ",
    Fields: "വയലുകൾ",
    "Farmer Groups": "കർഷക ഗ്രൂപ്പുകൾ",
    Bookings: "ബുക്കിംഗുകൾ",
    AgriQueue: "ക്യൂ (AgriQueue)",
    Schedule: "സമയക്രമം",
    "Operator Availability": "ഓപ്പറേറ്റർ ലഭ്യത",
    Disruptions: "തടസ്സങ്ങൾ",
    RainSync: "മഴ വിവരങ്ങൾ",
    "All Field Jobs": "എല്ലാ ഫീൽഡ് ജോലികളും",
    "Fuel Management": "ഇന്ധന നിയന്ത്രണം",
    Fleet: "യന്ത്ര ശേഖരം",
    Maintenance: "അറ്റകുറ്റപ്പണി",
    Breakdowns: "തകരാറുകൾ",
    "Spare Parts Inventory": "സ്പെയർ പാർട്സ് സ്റ്റോക്ക്",
    "Tool Inventory": "ഉപകരണ ശേഖരം",
    "Finance & Billing": "ധനകാര്യവും ബില്ലിംഗും",
    Payroll: "ശമ്പള വിതരണം",
    "Subsidies & Loans": "സബ്സിഡിയും വായ്പകളും",
    Reports: "റിപ്പോർട്ടുകൾ",
    "User Management": "ഉപയോക്താക്കൾ",
    Settings: "ക്രമീകരണങ്ങൾ",
    Notifications: "അറിയിപ്പുകൾ",
    "My Profile": "എന്റെ പ്രൊഫൈൽ",
    "Search pages…": "പേജുകൾ തിരയുക…",
    "Sign out": "സൈൻ ഔട്ട്",
    "Welcome back": "സ്വാഗതം",
    "Email address": "ഇമെയിൽ വിലാസം",
    Password: "പാസ്‌വേഡ്",
    "Sign in": "ലോഗിൻ ചെയ്യുക",
    "Signing in…": "ലോഗിൻ ചെയ്യുന്നു…",
    "Business Overview": "ബിസിനസ് അവലോകനം",
    "Business reports": "ബിസിനസ് റിപ്പോർട്ടുകൾ",
    "Selected period": "തിരഞ്ഞെടുത്ത കാലയളവ്",
    Today: "ഇന്ന്",
    "7 days": "7 ദിവസം",
    "30 days": "30 ദിവസം",
    From: "മുതൽ",
    Through: "വരെ",
    "Rental revenue": "വാടക വരുമാനം",
    Collected: "ലഭിച്ച തുക",
    "Operating costs": "പ്രവർത്തന ചെലവ്",
    "Completed jobs": "പൂർത്തിയായ ജോലികൾ",
    "Monthly performance": "പ്രതിമാസ പ്രകടനം",
    "Attention needed now": "ഉടൻ ശ്രദ്ധിക്കേണ്ടവ",
    "Current balances and operations": "നിലവിലെ ബാക്കിയുള്ള തുകയും പ്രവർത്തനങ്ങളും",
    Outstanding: "ബാക്കിയുള്ള തുക",
    "Active bookings": "സജീവ ബുക്കിംഗുകൾ",
    Equipment: "യന്ത്രങ്ങൾ",
    Available: "ലഭ്യമാണ്",
    "In operation": "പ്രവർത്തനത്തിൽ",
    Overdue: "കാലാവധി കഴിഞ്ഞവ",
    "Service alerts": "സർവീസ് അറിയിപ്പുകൾ",
    "Overdue tools": "തിരികെ ലഭിക്കാനുള്ള ഉപകരണങ്ങൾ",
    "Low stock": "കുറഞ്ഞ സ്റ്റോക്ക്",
    "Current village balances": "ഗ്രാമം തിരിച്ചുള്ള ബാക്കി",
    "Receipts by method": "പേയ്മെന്റ് രീതി അനുസരിച്ച്",
    "Machine contribution": "യന്ത്രങ്ങളുടെ സംഭാവന",
    "Recent receipts": "സമീപകാല രസീതുകൾ",
    "Operator Dashboard": "ഓപ്പറേറ്റർ ഡാഷ്ബോർഡ്",
    "Completed today": "ഇന്ന് പൂർത്തിയായത്",
    "Working hours today": "ഇന്നത്തെ പ്രവൃത്തി മണിക്കൂർ",
    "Open assigned job": "നൽകിയ ജോലി തുറക്കുക",
    "View FieldProof": "ഫീൽഡ്പ്രൂഫ് കാണുക",
    "Farmer Dashboard": "കർഷക ഡാഷ്ബോർഡ്",
    "My Bookings": "എന്റെ ബുക്കിംഗുകൾ",
    "My Fields": "എന്റെ വയലുകൾ",
    "My Bills": "എന്റെ ബില്ലുകൾ",
    "My Payments": "എന്റെ പേയ്മെന്റുകൾ",
    "Digital Khata": "ഡിജിറ്റൽ ഖാത",
    "Record cash or UPI receipt": "പണം അല്ലെങ്കിൽ UPI രസീത് രേഖപ്പെടുത്തുക",
    "Print statement": "സ്റ്റേറ്റ്മെന്റ് പ്രിന്റ് ചെയ്യുക",
    "Mechanic Dashboard": "മെക്കാനിക് ഡാഷ്ബോർഡ്",
    "Booking Management": "ബുക്കിംഗ് മാനേജ്മെന്റ്",
    "Equipment Fleet": "യന്ത്ര ശേഖരം",
    "Search records": "രേഖകൾ തിരയുക",
  },
  ta: {
    Workspace: "பணியிடம்",
    Operations: "செயல்பாடுகள்",
    Assets: "இயந்திரங்கள் & கருவிகள்",
    Business: "வணிகம் & நிதி",
    Administration: "நிர்வாகம்",
    Overview: "வணிக சுருக்கம்",
    "Request Inbox": "கோரிக்கை பெட்டி",
    Farmers: "விவசாயிகள்",
    Fields: "நிலங்கள்",
    "Farmer Groups": "விவசாயி குழுக்கள்",
    Bookings: "முன்பதிவுகள்",
    AgriQueue: "வரிசை (AgriQueue)",
    Schedule: "கால அட்டவணை",
    "Operator Availability": "ஆபரேட்டர் கிடைப்பு",
    Disruptions: "தடங்கல்கள்",
    RainSync: "மழை தகவல்",
    "All Field Jobs": "அனைத்து வயல் பணிகள்",
    "Fuel Management": "எரிபொருள் நிர்வாகம்",
    Fleet: "இயந்திர தொகுப்பு",
    Maintenance: "பராமரிப்பு",
    Breakdowns: "பழுதுகள்",
    "Spare Parts Inventory": "உதிரி பாகங்கள் இருப்பு",
    "Tool Inventory": "கருவிகள் இருப்பு",
    "Finance & Billing": "நிதி & பில்லிங்",
    Payroll: "சம்பள நிர்வாகம்",
    "Subsidies & Loans": "மானியம் & கடன்கள்",
    Reports: "அறிக்கைகள்",
    "User Management": "பயனர் நிர்வாகம்",
    Settings: "அமைப்புகள்",
    Notifications: "அறிவிப்புகள்",
    "My Profile": "என் சுயவிவரம்",
    "Search pages…": "பக்கங்களை தேடு…",
    "Sign out": "வெளியேறு",
    "Welcome back": "நல்வரவு",
    "Email address": "மின்னஞ்சல் முகவரி",
    Password: "கடவுச்சொல்",
    "Sign in": "உள்நுழைக",
    "Signing in…": "உள்நுழைகிறது…",
    "Business Overview": "வணிக சுருக்கம்",
    "Business reports": "வணிக அறிக்கைகள்",
    "Selected period": "தேர்ந்தெடுக்கப்பட்ட காலம்",
    Today: "இன்று",
    "7 days": "7 நாட்கள்",
    "30 days": "30 நாட்கள்",
    From: "முதல்",
    Through: "வரை",
    "Rental revenue": "வாடகை வருவாய்",
    Collected: "வசூலான தொகை",
    "Operating costs": "செயல்பாட்டு செலவு",
    "Completed jobs": "முடிந்த பணிகள்",
    "Monthly performance": "மாதாந்திர செயல்பாடு",
    "Attention needed now": "உடனடி கவனம் தேவை",
    "Current balances and operations": "தற்போதைய நிலுவை மற்றும் செயல்பாடுகள்",
    Outstanding: "நிலுவை தொகை",
    "Active bookings": "செயலில் உள்ள முன்பதிவுகள்",
    Equipment: "இயந்திரங்கள்",
    Available: "கிடைக்கிறது",
    "In operation": "பணியில் உள்ளது",
    Overdue: "காலாவதியானவை",
    "Service alerts": "சேவை எச்சரிக்கை",
    "Overdue tools": "திரும்ப பெற வேண்டிய கருவிகள்",
    "Low stock": "குறைந்த இருப்பு",
    "Current village balances": "கிராம வாரியான நிலுவை",
    "Receipts by method": "கட்டண முறை வாரியாக",
    "Machine contribution": "இயந்திர பங்களிப்பு",
    "Recent receipts": "சமீபத்திய ரசீதுகள்",
    "Operator Dashboard": "ஆபரேட்டர் முகப்பு",
    "Completed today": "இன்று முடிந்தவை",
    "Working hours today": "இன்றைய பணி நேரம்",
    "Open assigned job": "ஒதுக்கப்பட்ட பணியை திற",
    "View FieldProof": "பணி ஆதாரம் பார்",
    "Farmer Dashboard": "விவசாயி முகப்பு",
    "My Bookings": "என் முன்பதிவுகள்",
    "My Fields": "என் நிலங்கள்",
    "My Bills": "என் பில்கள்",
    "My Payments": "என் கட்டணங்கள்",
    "Digital Khata": "டிஜிட்டல் கணக்கு",
    "Record cash or UPI receipt": "பணம் அல்லது UPI ரசீது பதிவு செய்",
    "Print statement": "அறிக்கை அச்சிடு",
    "Mechanic Dashboard": "மெக்கானிக் முகப்பு",
    "Booking Management": "முன்பதிவு நிர்வாகம்",
    "Equipment Fleet": "இயந்திர தொகுப்பு",
    "Search records": "பதிவுகளை தேடு",
  },
};

const hints: Record<Language, Dict> = {
  en: {
    "Rental revenue":
      "Total billed rental income (excluding tax) in the selected period.",
    Collected: "Cash and UPI payments received in the selected period.",
    "Operating costs":
      "Fuel, repair parts, labour, and approved operator wages.",
    "Completed jobs": "Field jobs finished and verified in this period.",
    Outstanding: "Unpaid balance across all issued farmer invoices.",
    "Digital Khata": "Farmer-wise passbook showing bills, payments, and dues.",
    "Search pages…": "Quickly jump to any module or screen by name.",
    Language: "Switch display language (English, Hindi, Malayalam, Tamil).",
  },
  hi: {
    "Rental revenue": "चयनित अवधि में कुल बिल किराया आय (कर रहित)।",
    Collected: "चयनित अवधि में प्राप्त नकद और UPI भुगतान।",
    "Operating costs": "ईंधन, मरम्मत पार्ट्स, श्रम और ऑपरेटर वेतन खर्च।",
    "Completed jobs": "इस अवधि में पूरे और सत्यापित खेत कार्य।",
    Outstanding: "सभी जारी किसान बिलों पर कुल बकाया राशि।",
    "Digital Khata": "किसान-वार पासबुक: बिल, भुगतान और बकाया देखें।",
    "Search pages…": "नाम से किसी भी पेज या सेवा पर तुरंत जाएं।",
    Language: "भाषा बदलें (English, हिन्दी, മലയാളം, தமிழ்)।",
  },
  ml: {
    "Rental revenue": "തിരഞ്ഞെടുത്ത കാലയളവിലെ ആകെ വാടക വരുമാനം (നികുതി ഒഴികെ).",
    Collected: "തിരഞ്ഞെടുത്ത കാലയളവിൽ ലഭിച്ച പണവും UPI പേയ്മെന്റുകളും.",
    "Operating costs": "ഇന്ധനം, സ്പെയർ പാർട്സ്, അറ്റകുറ്റപ്പണി, ശമ്പള ചെലവുകൾ.",
    "Completed jobs": "ഈ കാലയളവിൽ പൂർത്തിയായ ഫീൽഡ് ജോലികൾ.",
    Outstanding: "കർഷകരുടെ ബില്ലുകളിൽ ഇനി ലഭിക്കാനുള്ള ആകെ തുക.",
    "Digital Khata": "കർഷകരുടെ ബില്ലുകളും പേയ്മെന്റുകളും കാണുന്ന ഡിജിറ്റൽ പാസ്ബുക്ക്.",
    "Search pages…": "ഏത് പേജിലേക്കും വേഗത്തിൽ പോകാൻ തിരയുക.",
    Language: "ഭാഷ മാറ്റുക (English, हिन्दी, മലയാളം, தமிழ்).",
  },
  ta: {
    "Rental revenue": "தேர்ந்தெடுக்கப்பட்ட காலத்தில் மொத்த வாடகை வருவாய் (வரி நீங்கலாக).",
    Collected: "தேர்ந்தெடுக்கப்பட்ட காலத்தில் பெற்ற பணம் மற்றும் UPI வசூல்.",
    "Operating costs": "எரிபொருள், உதிரி பாகங்கள், பழுது மற்றும் ஊதிய செலவுகள்.",
    "Completed jobs": "இந்த காலத்தில் முடிந்த வயல் பணிகள்.",
    Outstanding: "விவசாயிகளின் அனைத்து பில்களிலும் உள்ள நிலுவை தொகை.",
    "Digital Khata": "விவசாயி வாரியான பில், கட்டணம் மற்றும் நிலுவை கணக்கு புத்தகம்.",
    "Search pages…": "எந்த பக்கத்திற்கும் விரைவாக செல்ல தேடவும்.",
    Language: "மொழியை மாற்றவும் (English, हिन्दी, മലയാളം, தமிழ்).",
  },
};

type LanguageContextValue = {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (text: string) => string;
  hint: (key: string, fallback?: string) => string | undefined;
};

const LanguageContext = createContext<LanguageContextValue>({
  lang: "en",
  setLang: () => {},
  t: (text) => text,
  hint: (_key, fallback) => fallback,
});

const STORAGE_KEY = "agriflow.lang";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "hi" || saved === "ml" || saved === "ta")
        return saved;
    } catch {
      // ignore storage errors
    }
    return "en";
  });

  const setLang = (next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = (text: string) => translations[lang][text] ?? text;
  const hint = (key: string, fallback?: string) =>
    hints[lang][key] ?? hints.en[key] ?? fallback;

  return (
    <LanguageContext.Provider value={{ lang, setLang, t, hint }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
