const CROPS = {
  en: { "1": "Paddy", "2": "Rice", "3": "Maize", "4": "Chilli", "5": "Cotton", "6": "Other" },
  te: { "1": "వరి", "2": "బియ్యం", "3": "మొక్కజొన్న", "4": "మిర్చి", "5": "పత్తి", "6": "ఇతర పంట" },
  hi: { "1": "धान", "2": "चावल", "3": "मक्का", "4": "मिर्च", "5": "कपास", "6": "अन्य फसल" },
};

const UNITS = {
  en: { kg: "kilograms", quintal: "quintals", tonne: "tonnes" },
  te: { kg: "కిలోలు", quintal: "క్వింటాళ్లు", tonne: "టన్నులు" },
  hi: { kg: "किलो", quintal: "क्विंटल", tonne: "टन" },
};

function fmt(template, vars = {}) {
  return String(template || "").replace(/\{(\w+)\}/g, (_m, k) =>
    vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ""
  );
}

const PROMPTS = {
  en: {
    greeting:
      "Welcome to FarmGuard AI Telephone Assistant. Please note, this call audio is not recorded. Press 1 for Telugu, 2 for English, or 3 for Hindi.",
    unknownOrBuyer:
      "Thank you for calling FarmGuard AI. Only registered farmers with a phone PIN can use this helpline. Please register or log in as a farmer on the FarmGuard AI website. Goodbye.",
    enterPin: "Please enter your 4 digit FarmGuard phone PIN followed by hash, or press all 4 digits.",
    authFailedGeneric:
      "Your PIN could not be verified or phone access is temporarily locked. Please check your 4 digit PIN in the FarmGuard AI website Profile page. Try again or wait 15 minutes.",
    mainMenu:
      "Main menu. Press 1 to sell your product. Press 2 for buyer wanted list. Press 3 for your products and orders. Press 4 for transport of approved orders. Press 9 to repeat, or 0 for support.",
    invalidKey: "That key is not valid. Please try again.",
    invalidBackToMenu: "Too many invalid keys. Returning to main menu. ",
    silenceRepeat: "We did not hear any key press. ",
    silenceGoodbye: "No key was pressed. Thank you for calling FarmGuard AI. Goodbye.",
    sellCrop:
      "Sell product. Choose crop: 1 Paddy, 2 Rice, 3 Maize, 4 Chilli, 5 Cotton, 6 Other. Press 0 for main menu.",
    sellQty: "Enter quantity as numbers followed by hash.",
    sellUnit: "Choose unit: 1 kilogram, 2 quintal, 3 tonne.",
    sellPrice: "Enter price per unit in rupees followed by hash.",
    sellLocation: "Location: press 1 to use your saved village {village}, or 0 for main menu.",
    sellGrade: "Quality grade: 1 Grade A, 2 Grade B, 3 Grade C, or 4 to skip.",
    sellAgmarkOpt:
      "Optional: press 1 to enter AGMARK number digits, or 2 to skip.",
    sellAgmarkDigits:
      "Enter AGMARK digits only followed by hash. Note: it will be shown as entered by you and not verified.",
    sellConfirm:
      "Summary: {qty} {unit} of {crop} at rupees {price} per {unit}, village {village}{gradePart}{agmarkPart}. Press 1 to confirm and list, or 2 to cancel.",
    sellSaved:
      "Your product is now listed on FarmGuard AI. You can add a photo later on the website. Returning to main menu. ",
    sellCancelled: "Listing cancelled. Nothing was saved. Returning to main menu. ",
    wantedEmpty: "There are no open buyer requirements matching your listed products right now. Returning to main menu. ",
    wantedItem:
      "Buyer wanted {idx} of {total}: {crop}, {qty} {unit}, area {location}{pricePart}. Press 1 if you can supply, 2 to skip, 9 to repeat, or 0 for main menu.",
    wantedPickProduct: "Choose which of your products to offer: {options}. Press the number.",
    wantedQty:
      "Enter quantity to offer up to {maxQty} {unit} followed by hash, or press hash to offer {maxQty}.",
    wantedConfirm:
      "Confirm offer: {qty} {unit} of {product} at rupees {price} per {unit}. Press 1 to confirm, or 2 to cancel.",
    wantedSent:
      "Your offer is sent. The buyer must approve it before an order is created. Returning to main menu. ",
    wantedFailed: "Could not send your offer right now. Returning to main menu. ",
    summaryRead:
      "Your account summary: {prodCount} listed products with {stockText}. Open buyer requests: {reqCount}. Approved wanted offers: {respCount}. Orders: {orderCount}. {latestOrder} Press 1 for more details, 9 to repeat, or 0 for main menu.",
    summaryNextItem: "Item {idx}: {line}. Press 1 for next, 9 to repeat, or 0 for main menu.",
    summaryEnd: "End of your items. Returning to main menu. ",
    transportEmpty:
      "You have no newly approved orders waiting for transport details right now. Returning to main menu. ",
    transportItem:
      "Order for {product}, {qty} {unit}, buyer area {location}. Press 1 if buyer collects from your farm, 2 if you will deliver, 9 for next order, or 0 for main menu.",
    transportDate:
      "Enter your expected delivery date as 4 digits day and month, DDMM, followed by hash. Example 2512 for 25 December.",
    transportConfirm:
      "Confirm transport: {methodText} for {product} on {dateText}. Press 1 to confirm, or 2 to cancel.",
    transportSaved:
      "Transport plan saved and the buyer has been notified. Returning to main menu. ",
    methodPickup: "Buyer collects from farm",
    methodDelivery: "Farmer delivery",
    supportForward: "Connecting you to FarmGuard AI farmer support. Please hold.",
    supportUnavailable:
      "Live phone support is not available right now. Please visit the FarmGuard AI website for help. Returning to main menu. ",
  },
  te: {
    greeting:
      "ఫార్మ్‌గార్డ్ AI ఫోన్ సహాయకుడికి స్వాగతం. ఈ కాల్ ఆడియో రికార్డ్ చేయబడదు. తెలుగుకు 1, ఇంగ్లీష్‌కు 2, హిందీకి 3 నొక్కండి.",
    unknownOrBuyer:
      "ఫార్మ్‌గార్డ్ AI కు కాల్ చేసినందుకు ధన్యవాదాలు. ఫోన్ పిన్ ఉన్న నమోదైన రైతులు మాత్రమే ఈ సేవను ఉపయోగించగలరు. దయచేసి ఫార్మ్‌గార్డ్ AI వెబ్‌సైట్‌లో నమోదు చేయండి. నమస్కారం.",
    enterPin: "దయచేసి మీ 4 అంకెల ఫోన్ పిన్ నొక్కి హాష్ నొక్కండి.",
    authFailedGeneric:
      "మీ పిన్ సరిపోలలేదు లేదా తాత్కాలికంగా లాక్ అయింది. దయచేసి వెబ్‌సైట్ ప్రొఫైల్‌లో మీ 4 అంకెల పిన్ చూసుకోండి లేదా 15 నిమిషాల తర్వాత ప్రయత్నించండి.",
    mainMenu:
      "ప్రధాన మెను. ఉత్పత్తి అమ్మకానికి 1, కొనుగోలుదారుల అవసరాలకు 2, మీ ఉత్పత్తులు ఆర్డర్లకు 3, రవాణా వివరాలకు 4, మళ్ళీ వినడానికి 9, సహాయానికి 0 నొక్కండి.",
    invalidKey: "తప్పు బటన్ నొక్కారు. దయచేసి మళ్ళీ ప్రయత్నించండి.",
    invalidBackToMenu: "చాలా తప్పు బటన్లు నొక్కారు. ప్రధాన మెనుకు వెళ్తున్నాము. ",
    silenceRepeat: "మీరు ఏ బటన్ నొక్కలేదు. ",
    silenceGoodbye: "ఏ బటన్ నొక్కలేదు. ఫార్మ్‌గార్డ్ AI కు కాల్ చేసినందుకు ధన్యవాదాలు. నమస్కారం.",
    sellCrop:
      "ఉత్పత్తి అమ్మకం. పంట ఎంచుకోండి: 1 వరి, 2 బియ్యం, 3 మొక్కజొన్న, 4 మిర్చి, 5 పత్తి, 6 ఇతర పంట. ప్రధాన మెనుకు 0 నొక్కండి.",
    sellQty: "పరిమాణం సంఖ్యలుగా నొక్కి హాష్ నొక్కండి.",
    sellUnit: "యూనిట్ ఎంచుకోండి: 1 కిలో, 2 క్వింటాల్, 3 టన్ను.",
    sellPrice: "యూనిట్ ధర రూపాయలలో నొక్కి హాష్ నొక్కండి.",
    sellLocation: "ప్రాంతం: మీ గ్రామం {village} ఉపయోగించడానికి 1 నొక్కండి, ప్రధాన మెనుకు 0 నొక్కండి.",
    sellGrade: "నాణ్యత గ్రేడ్: 1 గ్రేడ్ ఎ, 2 గ్రేడ్ బి, 3 గ్రేడ్ సి, దాటవేయడానికి 4 నొక్కండి.",
    sellAgmarkOpt: "ఐచ్ఛికం: అగ్‌మార్క్ నంబర్ ఇవ్వడానికి 1, దాటవేయడానికి 2 నొక్కండి.",
    sellAgmarkDigits:
      "అగ్‌మార్క్ అంకెలు మాత్రమే నొక్కి హాష్ నొక్కండి. ఇది ధృవీకరించనిదిగా మాత్రమే చూపబడుతుంది.",
    sellConfirm:
      "సారాంశం: {crop}, {qty} {unit}, ధర యూనిట్‌కు {price} రూపాయలు, గ్రామం {village}{gradePart}{agmarkPart}. నిర్ధారించడానికి 1, రద్దు చేయడానికి 2 నొక్కండి.",
    sellSaved:
      "మీ ఉత్పత్తి ఫార్మ్‌గార్డ్ AI లో నమోదైంది. తర్వాత వెబ్‌సైట్‌లో ఫోటో జోడించవచ్చు. ప్రధాన మెనుకు వెళ్తున్నాము. ",
    sellCancelled: "రద్దు చేయబడింది. ఏదీ సేవ్ చేయలేదు. ప్రధాన మెనుకు వెళ్తున్నాము. ",
    wantedEmpty: "ప్రస్తుతం మీ ఉత్పత్తులకు సరిపోయే కొనుగోలుదారుల అవసరాలు లేవు. ప్రధాన మెనుకు వెళ్తున్నాము. ",
    wantedItem:
      "అవసరం {idx}/{total}: {crop}, {qty} {unit}, ప్రాంతం {location}{pricePart}. సరఫరా చేయగలగితే 1, దాటవేయడానికి 2, మళ్ళీ వినడానికి 9, ప్రధాన మెనుకు 0 నొక్కండి.",
    wantedPickProduct: "మీ ఉత్పత్తిని ఎంచుకోండి: {options}. సంఖ్య నొక్కండి.",
    wantedQty:
      "{maxQty} {unit} వరకు పరిమాణం నొక్కి హాష్ నొక్కండి, లేదా {maxQty} పంపడానికి హాష్ నొక్కండి.",
    wantedConfirm:
      "ఆఫర్ నిర్ధారణ: {product}, {qty} {unit}, ధర {price} రూపాయలు. పంపడానికి 1, రద్దుకు 2 నొక్కండి.",
    wantedSent:
      "మీ ఆఫర్ పంపబడింది. కొనుగోలుదారు ఆమోదిస్తే ఆర్డర్ తయారవుతుంది. ప్రధాన మెనుకు వెళ్తున్నాము. ",
    wantedFailed: "ఆఫర్ పంపలేకపోయాము. ప్రధాన మెనుకు వెళ్తున్నాము. ",
    summaryRead:
      "మీ ఖాతా వివరాలు: {prodCount} ఉత్పత్తులు, {stockText}. కొత్త అభ్యర్థనలు {reqCount}. ఆమోదించిన ఆఫర్లు {respCount}. ఆర్డర్లు {orderCount}. {latestOrder} వివరాలకు 1, మళ్ళీ వినడానికి 9, మెనుకు 0 నొక్కండి.",
    summaryNextItem: "అంశం {idx}: {line}. తదుపరిదానికి 1, మళ్ళీ వినడానికి 9, మెనుకు 0 నొక్కండి.",
    summaryEnd: "వివరాలు పూర్తయ్యాయి. ప్రధాన మెనుకు వెళ్తున్నాము. ",
    transportEmpty:
      "ప్రస్తుతం రవాణా వివరాలు లేని ఆమోదించిన ఆర్డర్లు లేవు. ప్రధాన మెనుకు వెళ్తున్నాము. ",
    transportItem:
      "{product} ఆర్డర్, {qty} {unit}, ప్రాంతం {location}. కొనుగోలుదారు పొలం నుండి తీసుకెళ్తే 1, మీరు డెలివరీ చేస్తే 2, తదుపరిదానికి 9, మెనుకు 0 నొక్కండి.",
    transportDate:
      "డెలివరీ తేదీని 4 అంకెలుగా రోజు మరియు నెల నొక్కి హాష్ నొక్కండి. ఉదాహరణకు 2512.",
    transportConfirm:
      "రవాణా నిర్ధారణ: {product}, {methodText}, తేదీ {dateText}. నిర్ధారించడానికి 1, రద్దుకు 2 నొక్కండి.",
    transportSaved:
      "రవాణా వివరాలు సేవ్ అయ్యాయి మరియు కొనుగోలుదారుకు సమాచారం వెళ్ళింది. ప్రధాన మెనుకు వెళ్తున్నాము. ",
    methodPickup: "కొనుగోలుదారు పొలం నుండి పికప్",
    methodDelivery: "రైతు డెలివరీ",
    supportForward: "మిమ్మల్ని ఫార్మ్‌గార్డ్ AI సహాయకుడికి కలుపుతున్నాము. దయచేసి వేచి ఉండండి.",
    supportUnavailable:
      "ప్రస్తుతం ఫోన్ సహాయం అందుబాటులో లేదు. దయచేసి ఫార్మ్‌గార్డ్ AI వెబ్‌సైట్ చూడండి. ప్రధాన మెనుకు వెళ్తున్నాము. ",
  },
  hi: {
    greeting:
      "फार्मगार्ड AI फोन सहायक में आपका स्वागत है। कृपया ध्यान दें, यह कॉल रिकॉर्ड नहीं की जाती है। तेलुगु के लिए 1, अंग्रेजी के लिए 2, हिंदी के लिए 3 दबाएं।",
    unknownOrBuyer:
      "फार्मगार्ड AI पर कॉल करने के लिए धन्यवाद। केवल फोन पिन वाले पंजीकृत किसान इस सेवा का उपयोग कर सकते हैं। कृपया फार्मगार्ड AI वेबसाइट पर पंजीकरण करें। नमस्ते।",
    enterPin: "कृपया अपना 4 अंकों का फोन पिन दबाएं और हैश दबाएं।",
    authFailedGeneric:
      "आपका पिन सत्यापित नहीं हो सका या फोन लॉगिन अस्थायी रूप से लॉक है। कृपया वेबसाइट के प्रोफाइल पेज में अपना 4 अंकों का पिन देखें या 15 मिनट बाद प्रयास करें।",
    mainMenu:
      "मुख्य मेनू। फसल बेचने के लिए 1, खरीदारों की मांग के लिए 2, आपके उत्पाद और ऑर्डर के लिए 3, परिवहन के लिए 4, दोहराने के लिए 9, सहायता के लिए 0 दबाएं।",
    invalidKey: "गलत बटन दबाया गया। कृपया फिर से प्रयास करें।",
    invalidBackToMenu: "कई गलत बटन दबाए गए। मुख्य मेनू पर जा रहे हैं। ",
    silenceRepeat: "कोई बटन नहीं दबाया गया। ",
    silenceGoodbye: "कोई बटन नहीं दबाया गया। फार्मगार्ड AI पर कॉल करने के लिए धन्यवाद। नमस्ते।",
    sellCrop:
      "उत्पाद बेचें। फसल चुनें: 1 धान, 2 चावल, 3 मक्का, 4 मिर्च, 5 कपास, 6 अन्य। मुख्य मेनू के लिए 0 दबाएं।",
    sellQty: "मात्रा अंकों में दबाकर हैश दबाएं।",
    sellUnit: "इकाई चुनें: 1 किलो, 2 क्विंटल, 3 टन।",
    sellPrice: "प्रति इकाई कीमत रुपये में दबाकर हैश दबाएं।",
    sellLocation: "स्थान: अपना गांव {village} उपयोग करने के लिए 1 दबाएं, मुख्य मेनू के लिए 0 दबाएं।",
    sellGrade: "गुणवत्ता ग्रेड: 1 ग्रेड A, 2 ग्रेड B, 3 ग्रेड C, या छोड़ने के लिए 4 दबाएं।",
    sellAgmarkOpt: "वैकल्पिक: एगमार्क नंबर दर्ज करने के लिए 1, छोड़ने के लिए 2 दबाएं।",
    sellAgmarkDigits:
      "केवल एगमार्क अंक दबाकर हैश दबाएं। यह केवल आपके द्वारा दर्ज दिखाया जाएगा और सत्यापित नहीं होगा।",
    sellConfirm:
      "सारांश: {crop}, {qty} {unit}, कीमत {price} रुपये प्रति {unit}, गांव {village}{gradePart}{agmarkPart}। पक्का करने के लिए 1, रद्द करने के लिए 2 दबाएं।",
    sellSaved:
      "आपका उत्पाद फार्मगार्ड AI पर सूचीबद्ध हो गया है। बाद में वेबसाइट पर फोटो जोड़ सकते हैं। मुख्य मेनू पर जा रहे हैं। ",
    sellCancelled: "रद्द किया गया। कुछ भी सेव नहीं हुआ। मुख्य मेनू पर जा रहे हैं। ",
    wantedEmpty: "अभी आपके उत्पादों से मेल खाने वाली कोई खुली मांग नहीं है। मुख्य मेनू पर जा रहे हैं। ",
    wantedItem:
      "मांग {idx}/{total}: {crop}, {qty} {unit}, क्षेत्र {location}{pricePart}। देने के लिए 1, छोड़ने के लिए 2, दोहराने के लिए 9, मेनू के लिए 0 दबाएं।",
    wantedPickProduct: "अपना उत्पाद चुनें: {options}। नंबर दबाएं।",
    wantedQty:
      "{maxQty} {unit} तक की मात्रा दबाकर हैश दबाएं, या {maxQty} भेजने के लिए हैश दबाएं।",
    wantedConfirm:
      "प्रस्ताव पक्का करें: {product}, {qty} {unit}, कीमत {price} रुपये। भेजने के लिए 1, रद्द करने के लिए 2 दबाएं।",
    wantedSent:
      "आपका प्रस्ताव भेज दिया गया है। खरीदार की मंजूरी के बाद ही ऑर्डर बनेगा। मुख्य मेनू पर जा रहे हैं। ",
    wantedFailed: "प्रस्ताव भेजा नहीं जा सका। मुख्य मेनू पर जा रहे हैं। ",
    summaryRead:
      "आपका विवरण: {prodCount} उत्पाद, {stockText}। खुले अनुरोध {reqCount}। स्वीकृत प्रस्ताव {respCount}। ऑर्डर {orderCount}। {latestOrder} विवरण के लिए 1, दोहराने के लिए 9, मेनू के लिए 0 दबाएं।",
    summaryNextItem: "विवरण {idx}: {line}। अगले के लिए 1, दोहराने के लिए 9, मेनू के लिए 0 दबाएं।",
    summaryEnd: "विवरण समाप्त। मुख्य मेनू पर जा रहे हैं। ",
    transportEmpty:
      "परिवहन विवरण के लिए कोई नया स्वीकृत ऑर्डर नहीं है। मुख्य मेनू पर जा रहे हैं। ",
    transportItem:
      "{product} ऑर्डर, {qty} {unit}, क्षेत्र {location}। खरीदार खेत से उठाएगा तो 1, आप डिलीवर करेंगे तो 2, अगले के लिए 9, मेनू के लिए 0 दबाएं।",
    transportDate:
      "डिलीवरी तारीख 4 अंकों में दिन और महीना दबाकर हैश दबाएं। उदाहरण 2512।",
    transportConfirm:
      "परिवहन पक्का करें: {product}, {methodText}, तारीख {dateText}। पक्का करने के लिए 1, रद्द के लिए 2 दबाएं।",
    transportSaved:
      "परिवहन विवरण सेव हो गया और खरीदार को सूचना भेज दी गई। मुख्य मेनू पर जा रहे हैं। ",
    methodPickup: "खरीदार खेत से पिकअप करेगा",
    methodDelivery: "किसान डिलीवरी",
    supportForward: "आपको फार्मगार्ड AI किसान सहायता से जोड़ा जा रहा है। कृपया प्रतीक्षा करें।",
    supportUnavailable:
      "अभी फोन सहायता उपलब्ध नहीं है। कृपया मदद के लिए फार्मगार्ड AI वेबसाइट देखें। मुख्य मेनू पर जा रहे हैं। ",
  },
};

export function voiceT(lang, key, vars = {}) {
  const safeLang = PROMPTS[lang] ? lang : "en";
  const template = PROMPTS[safeLang][key] || PROMPTS.en[key] || key;
  return fmt(template, vars);
}

export function getVoiceCropLabel(lang, digitKey) {
  const safeLang = CROPS[lang] ? lang : "en";
  return CROPS[safeLang][digitKey] || CROPS.en[digitKey] || "Other";
}

export function getVoiceUnitLabel(lang, unit) {
  const safeLang = UNITS[lang] ? lang : "en";
  return UNITS[safeLang][unit] || unit;
}
