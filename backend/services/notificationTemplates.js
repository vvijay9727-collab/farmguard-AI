const ORDER_STATUS_LABELS = {
  en: {
    accepted: "Accepted",
    collection_scheduled: "Collection Scheduled",
    ready_for_pickup: "Ready for Pickup",
    in_transit: "In Transit",
    completed: "Completed",
    cancelled: "Cancelled",
  },
  te: {
    accepted: "అంగీకరించబడింది",
    collection_scheduled: "పికప్ షెడ్యూల్ అయింది",
    ready_for_pickup: "పికప్‌కు సిద్ధం",
    in_transit: "రవాణాలో ఉంది",
    completed: "పూర్తయింది",
    cancelled: "రద్దు చేయబడింది",
  },
  hi: {
    accepted: "स्वीकृत",
    collection_scheduled: "पिकअप तय",
    ready_for_pickup: "पिकअप के लिए तैयार",
    in_transit: "रास्ते में",
    completed: "पूर्ण",
    cancelled: "रद्द",
  },
};

export function buildNotificationMessage(type, params = {}, language = "en") {
  const lang = ["en", "te", "hi"].includes(language) ? language : "en";
  const product = params.productName || "crop";
  const qty = params.quantity ?? "";
  const unit = params.unit || "";
  const price = params.price ?? "";
  const count = params.messageCount ?? 1;
  const crop = params.cropName || "crop";
  const warnType = params.warningType || "heavy_rain";
  const warnValue = params.value ?? "";
  const statusLabel =
    ORDER_STATUS_LABELS[lang]?.[params.status] || params.status || "";

  const weatherAlertText = {
    en: {
      heavy_rain: `Forecast weather alert for ${params.locationName || "your farm"}: Heavy rain likely (${warnValue}%). Avoid spraying and protect harvested crops.`,
      high_temperature: `Forecast weather alert for ${params.locationName || "your farm"}: Very high heat expected (${warnValue}°C). Water crops early morning or evening.`,
      low_temperature: `Forecast weather alert for ${params.locationName || "your farm"}: Cold temperature expected (${warnValue}°C). Check sensitive crops.`,
      strong_wind: `Forecast weather alert for ${params.locationName || "your farm"}: Strong wind expected (${warnValue} km/h). Avoid spraying today.`,
    },
    te: {
      heavy_rain: `${params.locationName || "మీ పొలం"} వాతావరణ హెచ్చరిక: భారీ వర్షం సూచన (${warnValue}%). పిచికారీ ఆపి పంటను రక్షించండి.`,
      high_temperature: `${params.locationName || "మీ పొలం"} వాతావరణ హెచ్చరిక: అధిక ఉష్ణోగ్రత సూచన (${warnValue}°C). ఉదయం లేదా సాయంత్రం నీరు పెట్టండి.`,
      low_temperature: `${params.locationName || "మీ పొలం"} వాతావరణ హెచ్చరిక: తక్కువ ఉష్ణోగ్రత సూచన (${warnValue}°C). పంటలను గమనించండి.`,
      strong_wind: `${params.locationName || "మీ పొలం"} వాతావరణ హెచ్చరిక: బలమైన గాలులు (${warnValue} km/h). పిచికారీ వాయిదా వేయండి.`,
    },
    hi: {
      heavy_rain: `${params.locationName || "आपके खेत"} के लिए मौसम चेतावनी: भारी बारिश की संभावना (${warnValue}%)। छिड़काव न करें और फसल सुरक्षित रखें।`,
      high_temperature: `${params.locationName || "आपके खेत"} के लिए मौसम चेतावनी: तेज़ गर्मी की संभावना (${warnValue}°C)। सुबह या शाम सिंचाई करें।`,
      low_temperature: `${params.locationName || "आपके खेत"} के लिए मौसम चेतावनी: अधिक ठंड की संभावना (${warnValue}°C)। संवेदनशील फसलों की देखभाल करें।`,
      strong_wind: `${params.locationName || "आपके खेत"} के लिए मौसम चेतावनी: तेज़ हवा (${warnValue} km/h)। आज छिड़काव टालें।`,
    },
  };

  const templates = {
    en: {
      new_purchase_request: `New purchase request for ${product} (${qty} ${unit} at ₹${price}).`,
      buyer_counter_offer: `Buyer sent a counter-offer for ${product} (${qty} ${unit} at ₹${price}).`,
      buyer_cancelled_request: `Buyer cancelled their purchase request for ${product}.`,
      farmer_accepted_request: `Farmer accepted your offer for ${product}! Order confirmed.`,
      farmer_rejected_request: `Farmer rejected your purchase request for ${product}.`,
      farmer_counter_offer: `Farmer sent a counter-offer for ${product} (${qty} ${unit} at ₹${price}).`,
      new_message:
        count > 1
          ? `You have ${count} unread messages about ${product}.`
          : `New message about ${product}.`,
      order_status_changed: `Order for ${product} is now ${statusLabel}.`,
      collection_proposed: `Collection details proposed for ${product}. Please review and confirm.`,
      collection_confirmed: `Collection details confirmed for ${product}.`,
      order_cancelled: `Order for ${product} was cancelled.`,
      payment_marked_by_farmer: `Farmer marked payment received for ${product} (offline arrangement).`,
      harvest_reminder: `Harvest reminder: ${crop} is expected to be ready within 3 days.`,
      collection_reminder: `Collection reminder: Pickup/delivery for ${product} is scheduled within 24 hours.`,
      weather_alert: weatherAlertText.en[warnType] || weatherAlertText.en.heavy_rain,
      requirement_response: `Farmer responded to your requirement for ${product} (${qty} ${unit} at ₹${price}).`,
      requirement_approved: `Buyer approved your offer for ${product}! Order confirmed.`,
      requirement_rejected: `Buyer declined your response for ${product}.`,
    },
    te: {
      new_purchase_request: `${product} కోసం కొత్త కొనుగోలు అభ్యర్థన వచ్చింది (${qty} ${unit}, ₹${price}).`,
      buyer_counter_offer: `${product} కోసం కొనుగోలుదారు ప్రతి ఆఫర్ పంపారు (${qty} ${unit}, ₹${price}).`,
      buyer_cancelled_request: `${product} కోసం కొనుగోలుదారు అభ్యర్థనను రద్దు చేశారు.`,
      farmer_accepted_request: `${product} కోసం మీ ఆఫర్‌ను రైతు అంగీకరించారు! ఆర్డర్ నిర్ధారించబడింది.`,
      farmer_rejected_request: `${product} కోసం మీ అభ్యర్థనను రైతు తిరస్కరించారు.`,
      farmer_counter_offer: `${product} కోసం రైతు ప్రతి ఆఫర్ పంపారు (${qty} ${unit}, ₹${price}).`,
      new_message:
        count > 1
          ? `${product} గురించి మీకు ${count} చదవని సందేశాలు ఉన్నాయి.`
          : `${product} గురించి కొత్త సందేశం వచ్చింది.`,
      order_status_changed: `${product} ఆర్డర్ స్థితి ఇప్పుడు: ${statusLabel}.`,
      collection_proposed: `${product} కోసం పికప్ వివరాలు ప్రతిపాదించబడ్డాయి. పరిశీలించి నిర్ధారించండి.`,
      collection_confirmed: `${product} కోసం పికప్ వివరాలు నిర్ధారించబడ్డాయి.`,
      order_cancelled: `${product} ఆర్డర్ రద్దు చేయబడింది.`,
      payment_marked_by_farmer: `${product} కోసం చెల్లింపు అందిందని రైతు గుర్తించారు (ఆఫ్‌లైన్ విధానం).`,
      harvest_reminder: `కోత గుర్తు: ${crop} రాబోయే 3 రోజుల్లో కోతకు సిద్ధమయ్యే అవకాశం ఉంది.`,
      collection_reminder: `పికప్ గుర్తు: {product} పికప్/డెలివరీ రాబోయే 24 గంటల్లో ఉంది.`.replace("{product}", product),
      weather_alert: weatherAlertText.te[warnType] || weatherAlertText.te.heavy_rain,
      requirement_response: `${product} కోసం మీ అవసరానికి రైతు స్పందించారు (${qty} ${unit}, ₹${price}).`,
      requirement_approved: `${product} కోసం మీ ప్రతిపాదనను కొనుగోలుదారు అంగీకరించారు! ఆర్డర్ నిర్ధారించబడింది.`,
      requirement_rejected: `${product} కోసం మీ స్పందనను కొనుగోలుదారు తిరస్కరించారు.`,
    },
    hi: {
      new_purchase_request: `${product} के लिए नया खरीद अनुरोध आया है (${qty} ${unit}, ₹${price})।`,
      buyer_counter_offer: `खरीदार ने ${product} के लिए नया प्रस्ताव भेजा है (${qty} ${unit}, ₹${price})।`,
      buyer_cancelled_request: `खरीदार ने ${product} का खरीद अनुरोध रद्द कर दिया है।`,
      farmer_accepted_request: `किसान ने ${product} के लिए आपका प्रस्ताव स्वीकार कर लिया! ऑर्डर पक्का हो गया।`,
      farmer_rejected_request: `किसान ने ${product} का खरीद अनुरोध अस्वीकार कर दिया।`,
      farmer_counter_offer: `किसान ने ${product} के लिए नया प्रस्ताव भेजा है (${qty} ${unit}, ₹${price})।`,
      new_message:
        count > 1
          ? `${product} के बारे में आपके ${count} अपठित संदेश हैं।`
          : `${product} के बारे में नया संदेश आया है।`,
      order_status_changed: `${product} का ऑर्डर अब ${statusLabel} है।`,
      collection_proposed: `${product} के लिए पिकअप विवरण प्रस्तावित हुए हैं। कृपया जाँचकर पक्का करें।`,
      collection_confirmed: `${product} के लिए पिकअप विवरण पक्के हो गए हैं।`,
      order_cancelled: `${product} का ऑर्डर रद्द कर दिया गया।`,
      payment_marked_by_farmer: `किसान ने ${product} का भुगतान प्राप्त चिह्नित किया है (ऑफ़लाइन व्यवस्था)।`,
      harvest_reminder: `कटाई की याद दिलाना: ${crop} अगले 3 दिनों में कटाई के लिए तैयार हो सकता है।`,
      collection_reminder: `पिकअप की याद दिलाना: ${product} की डिलीवरी/पिकअप अगले 24 घंटों में तय है।`,
      weather_alert: weatherAlertText.hi[warnType] || weatherAlertText.hi.heavy_rain,
      requirement_response: `किसान ने आपकी ${product} की ज़रूरत पर जवाब दिया है (${qty} ${unit}, ₹${price})।`,
      requirement_approved: `खरीदार ने ${product} के लिए आपका प्रस्ताव स्वीकार कर लिया! ऑर्डर पक्का हो गया।`,
      requirement_rejected: `खरीदार ने ${product} के लिए आपका प्रस्ताव अस्वीकार कर दिया।`,
    },
  };

  return templates[lang][type] || templates.en[type] || "FarmGuard AI update.";
}
