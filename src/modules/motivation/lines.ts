/**
 * Motivational lines, by situation and voice. Each line is [English, Hindi, Marathi]; {words} are filled with the
 * person's own numbers. Add freely: a line is only reused once the others for that moment have been shown.
 */
export const VOICES = ["gentle", "straight", "funny", "numbers"] as const;
export type Voice = (typeof VOICES)[number];
export type Line = readonly [en: string, hi: string, mr: string];
type ByVoice = Record<Voice, readonly Line[]>;

export const LINES = {
  comeback: {
    gentle: [
      ["{n} quiet days. That's life. One small thing restarts it.", "{n} दिन शांत रहे। होता है। एक छोटा काम फिर शुरू कर देगा।", "{n} दिवस शांत गेले. होतं असं. एक छोटी गोष्ट पुन्हा सुरुवात करेल."],
      ["Good to see you. No catching up needed, just today.", "आपको देखकर अच्छा लगा। पिछला पूरा करने की ज़रूरत नहीं, बस आज।", "तुम्हाला पाहून छान वाटलं. मागचं भरून काढायची गरज नाही, फक्त आज."],
      ["Your plan waited. Start as small as you like.", "आपका प्लान इंतज़ार कर रहा था। जितना छोटा चाहें, उतने से शुरू करें।", "तुमचा प्लॅन वाट पाहत होता. हवं तितकं छोटं सुरू करा."],
    ],
    straight: [
      ["{n} days off. The next one is the one that matters.", "{n} दिन छूटे। अब अगला दिन ही मायने रखता है।", "{n} दिवस गेले. आता पुढचा दिवसच महत्त्वाचा."],
      ["Gaps happen. Long gaps are a choice. Do one thing today.", "गैप होता है। लंबा गैप चुनाव है। आज एक काम करें।", "गॅप होतो. लांब गॅप ही निवड असते. आज एक गोष्ट करा."],
      ["No need to restart the plan. Just rejoin it today.", "प्लान दोबारा शुरू करने की ज़रूरत नहीं। आज बस जुड़ जाइए।", "प्लॅन पुन्हा सुरू करायची गरज नाही. आज फक्त परत सामील व्हा."],
    ],
    funny: [
      ["{n} days. Your shoes have started a support group.", "{n} दिन। आपके जूतों ने सहायता समूह बना लिया है।", "{n} दिवस. तुमच्या बुटांनी आधार गट सुरू केलाय."],
      ["The dumbbells asked about you. Awkward.", "डम्बल आपका हाल पूछ रहे थे। अजीब लगा।", "डंबेल्स तुमची चौकशी करत होते. अवघड झालं."],
      ["Plot twist: today you turn up.", "कहानी में मोड़: आज आप आ गए।", "कथेत वळण: आज तुम्ही हजर."],
    ],
    numbers: [["{n} days with nothing logged.", "{n} दिन से कुछ दर्ज नहीं।", "{n} दिवस काहीही नोंद नाही."]],
  },
  done: {
    gentle: [
      ["Done for today. Be pleased with that.", "आज का हो गया। खुश होइए।", "आजचं झालं. आनंद घ्या."],
      ["You showed up. That's the hard part.", "आप आए। यही सबसे मुश्किल था।", "तुम्ही आलात. हेच सगळ्यात अवघड होतं."],
      ["Lovely. Now eat well and sleep.", "बढ़िया। अब अच्छा खाइए और सोइए।", "छान. आता नीट खा आणि झोपा."],
    ],
    straight: [
      ["Session done. Now protect it: protein and sleep.", "सेशन पूरा। अब इसे बचाइए: प्रोटीन और नींद।", "सेशन झालं. आता ते जपा: प्रोटीन आणि झोप."],
      ["That's a vote for the person you said you'd be.", "यह उस इंसान के पक्ष में एक वोट है जो आप बनना चाहते थे।", "तुम्हाला जसं व्हायचं होतं त्या बाजूने हे एक मत."],
      ["Logged. Same again next time.", "दर्ज हुआ। अगली बार भी यही।", "नोंद झाली. पुढच्या वेळीही हेच."],
    ],
    funny: [
      ["Done. You may now mention it casually to everyone.", "हो गया। अब सबको यूँ ही बता सकते हैं।", "झालं. आता सगळ्यांना सहज सांगू शकता."],
      ["Muscles have been notified.", "मांसपेशियों को सूचना दे दी गई है।", "स्नायूंना कळवलं आहे."],
      ["The sofa lost today. Well played.", "आज सोफ़ा हार गया। शाबाश।", "आज सोफा हरला. शाब्बास."],
    ],
    numbers: [["Workout done today. {week} this week.", "आज वर्कआउट पूरा। इस हफ़्ते {week}।", "आज वर्कआउट झालं. या आठवड्यात {week}."]],
  },
  lift: {
    gentle: [
      ["Last time: {ex}, {kg} kg for {reps}. You know you can do that again.", "पिछली बार: {ex}, {kg} kg × {reps}। आप यह फिर कर सकते हैं।", "मागच्या वेळी: {ex}, {kg} kg × {reps}. तुम्ही हे पुन्हा करू शकता."],
      ["{kg} kg on {ex} last time. Be proud, then warm up.", "पिछली बार {ex} में {kg} kg। गर्व करें, फिर वार्म-अप।", "मागच्या वेळी {ex} मध्ये {kg} kg. अभिमान वाटू द्या, मग वॉर्म-अप."],
    ],
    straight: [
      ["{ex}: {kg} kg × {reps} last time. Beat it by one rep.", "{ex}: पिछली बार {kg} kg × {reps}। एक रेप ज़्यादा करें।", "{ex}: मागच्या वेळी {kg} kg × {reps}. एक रेप जास्त करा."],
      ["You've already lifted {kg} kg on {ex}. Today isn't the day to do less.", "{ex} में {kg} kg आप उठा चुके हैं। आज कम करने का दिन नहीं।", "{ex} मध्ये {kg} kg तुम्ही उचललं आहे. आज कमी करायचा दिवस नाही."],
    ],
    funny: [
      ["{kg} kg of {ex} is waiting and it has been talking about you.", "{ex} का {kg} kg इंतज़ार में है और आपकी बातें कर रहा है।", "{ex} चं {kg} kg वाट पाहतंय आणि तुमच्याबद्दल बोलतंय."],
      ["Last time you did {reps} reps of {ex}. Do {reps} and one. For drama.", "पिछली बार {ex} के {reps} रेप किए। इस बार एक और, मज़े के लिए।", "मागच्या वेळी {ex} चे {reps} रेप केले. यावेळी आणखी एक, मजा म्हणून."],
    ],
    numbers: [["Last {ex}: {kg} kg × {reps}.", "पिछला {ex}: {kg} kg × {reps}।", "मागचं {ex}: {kg} kg × {reps}."]],
  },
  oneLeft: {
    gentle: [
      ["One more session and your week is complete.", "एक और सेशन और हफ़्ता पूरा।", "आणखी एक सेशन आणि आठवडा पूर्ण."],
      ["So close: {week} this week. One left.", "बहुत पास: इस हफ़्ते {week}। एक बाकी।", "अगदी जवळ: या आठवड्यात {week}. एक बाकी."],
    ],
    straight: [
      ["{week} this week. Finish it.", "इस हफ़्ते {week}। पूरा करें।", "या आठवड्यात {week}. पूर्ण करा."],
      ["One session separates a good week from a full one.", "एक सेशन ही अच्छे हफ़्ते को पूरा हफ़्ता बनाता है।", "एक सेशन चांगल्या आठवड्याला पूर्ण आठवडा बनवतं."],
    ],
    funny: [
      ["One to go. Don't leave the set of three lonely.", "एक बाकी। सेट को अधूरा मत छोड़िए।", "एक बाकी. संच अपूर्ण ठेवू नका."],
      ["{week}. Your future self is already bragging.", "{week}। आपका भविष्य वाला रूप अभी से शेखी बघार रहा है।", "{week}. भविष्यातले तुम्ही आत्ताच बढाया मारताय."],
    ],
    numbers: [["Workouts: {week}. 1 left.", "वर्कआउट: {week}। 1 बाकी।", "वर्कआउट: {week}. 1 बाकी."]],
  },
  lowSleep: {
    gentle: [
      ["You slept {sleep}. Go lighter today, and still go.", "आप {sleep} सोए। आज हल्का करें, पर करें।", "तुम्ही {sleep} झोपलात. आज हलकं करा, पण करा."],
      ["A short night ({sleep}). A walk counts fully today.", "रात छोटी रही ({sleep})। आज टहलना भी पूरा गिना जाएगा।", "रात्र लहान होती ({sleep}). आज चालणंही पूर्ण धरलं जाईल."],
    ],
    straight: [
      ["{sleep} of sleep. Do the short version, not nothing.", "नींद {sleep}। छोटा वर्ज़न करें, कुछ न करना नहीं।", "झोप {sleep}. छोटी आवृत्ती करा, काहीच नाही असं नको."],
      ["Tired counts. Skip the personal best, not the session.", "थकान ठीक है। रिकॉर्ड छोड़ें, सेशन नहीं।", "थकवा चालेल. रेकॉर्ड सोडा, सेशन नाही."],
    ],
    funny: [
      ["{sleep} of sleep. Lift like a tired hero.", "नींद {sleep}। थके हुए हीरो की तरह उठाइए।", "झोप {sleep}. थकलेल्या हिरोसारखं उचला."],
      ["You're running on {sleep}. So do not actually run.", "आप {sleep} पर चल रहे हैं। तो दौड़िए मत।", "तुम्ही {sleep} वर चालताय. म्हणून धावू नका."],
    ],
    numbers: [["Sleep last night: {sleep}.", "पिछली रात नींद: {sleep}।", "काल रात्री झोप: {sleep}."]],
  },
  protein: {
    gentle: [
      ["{days} protein days this week. Lovely rhythm.", "इस हफ़्ते {days} प्रोटीन वाले दिन। बढ़िया लय।", "या आठवड्यात {days} प्रोटीनचे दिवस. छान लय."],
      ["You've hit protein {days} times this week. One more today?", "इस हफ़्ते {days} बार प्रोटीन पूरा। आज भी?", "या आठवड्यात {days} वेळा प्रोटीन पूर्ण. आजही?"],
    ],
    straight: [
      ["Protein hit on {days} days. Don't let today break it.", "{days} दिन प्रोटीन पूरा। आज इसे टूटने न दें।", "{days} दिवस प्रोटीन पूर्ण. आज ते मोडू देऊ नका."],
      ["{days} good protein days. That's how muscle is kept.", "{days} अच्छे प्रोटीन दिन। ऐसे ही मांसपेशी बचती है।", "{days} चांगले प्रोटीन दिवस. स्नायू असेच टिकतात."],
    ],
    funny: [
      ["{days} protein days. The paneer is proud of you.", "{days} प्रोटीन दिन। पनीर को आप पर गर्व है।", "{days} प्रोटीन दिवस. पनीरला तुमचा अभिमान आहे."],
      ["{days} days of protein. Eggs everywhere are nervous.", "{days} दिन प्रोटीन। अंडे घबराए हुए हैं।", "{days} दिवस प्रोटीन. अंडी घाबरली आहेत."],
    ],
    numbers: [["Protein target met: {days} days this week.", "प्रोटीन लक्ष्य: इस हफ़्ते {days} दिन।", "प्रोटीन लक्ष्य: या आठवड्यात {days} दिवस."]],
  },
  weight: {
    gentle: [
      ["{kg} kg lighter since {since}. Gently does it.", "{since} से {kg} kg कम। धीरे-धीरे सही है।", "{since} पासून {kg} kg कमी. हळूहळू हेच योग्य."],
      ["Look back: {kg} kg down since {since}. You did that.", "पीछे देखें: {since} से {kg} kg कम। यह आपने किया।", "मागे पाहा: {since} पासून {kg} kg कमी. हे तुम्ही केलंत."],
    ],
    straight: [
      ["{kg} kg down since {since}. It's working. Keep doing it.", "{since} से {kg} kg कम। असर हो रहा है। जारी रखें।", "{since} पासून {kg} kg कमी. परिणाम होतोय. चालू ठेवा."],
      ["Down {kg} kg. Slow is what stays off.", "{kg} kg कम। धीमा घटा वज़न ही टिकता है।", "{kg} kg कमी. हळू घटलेलं वजनच टिकतं."],
    ],
    funny: [
      ["{kg} kg has left the building since {since}.", "{since} से {kg} kg विदा हो चुके हैं।", "{since} पासून {kg} kg निघून गेलेत."],
      ["You've misplaced {kg} kg. Please don't look for it.", "आपके {kg} kg खो गए हैं। कृपया ढूँढें नहीं।", "तुमचे {kg} kg हरवलेत. कृपया शोधू नका."],
    ],
    numbers: [["Weight: -{kg} kg since {since}.", "वज़न: {since} से -{kg} kg।", "वजन: {since} पासून -{kg} kg."]],
  },
  waist: {
    gentle: [
      ["The scale held still, your waist didn't: {cm} cm less.", "तराज़ू रुका रहा, कमर नहीं: {cm} cm कम।", "काटा थांबला, कंबर नाही: {cm} cm कमी."],
      ["{cm} cm off your waist. Some progress hides from the scale.", "कमर से {cm} cm कम। कुछ तरक्की तराज़ू में नहीं दिखती।", "कंबरेतून {cm} cm कमी. काही प्रगती काट्यावर दिसत नाही."],
    ],
    straight: [
      ["Same weight, {cm} cm less waist. That's fat off, muscle on.", "वज़न वही, कमर {cm} cm कम। चर्बी घटी, मांसपेशी बढ़ी।", "वजन तेच, कंबर {cm} cm कमी. चरबी घटली, स्नायू वाढले."],
      ["Ignore the scale this week. Waist: down {cm} cm.", "इस हफ़्ते तराज़ू भूलें। कमर: {cm} cm कम।", "या आठवड्यात काटा विसरा. कंबर: {cm} cm कमी."],
    ],
    funny: [
      ["Your belt has news: {cm} cm of it.", "आपकी बेल्ट के पास ख़बर है: {cm} cm की।", "तुमच्या पट्ट्याकडे बातमी आहे: {cm} cm ची."],
      ["The scale is sulking. Your waist is {cm} cm smaller anyway.", "तराज़ू रूठा है। कमर फिर भी {cm} cm कम है।", "काटा रुसलाय. तरी कंबर {cm} cm कमी आहे."],
    ],
    numbers: [["Waist: -{cm} cm, weight steady.", "कमर: -{cm} cm, वज़न स्थिर।", "कंबर: -{cm} cm, वजन स्थिर."]],
  },
  milestone: {
    gentle: [
      ["{n} more and it's your {target}th workout.", "{n} और, फिर आपका {target}वाँ वर्कआउट।", "आणखी {n}, मग तुमचं {target}वं वर्कआउट."],
      ["Quietly getting close to workout number {target}.", "चुपचाप {target}वें वर्कआउट के पास पहुँच रहे हैं।", "शांतपणे {target}व्या वर्कआउटजवळ पोहोचताय."],
    ],
    straight: [
      ["{n} sessions from {target}. Go and get it.", "{target} से {n} सेशन दूर। जाइए, पूरा करें।", "{target} पासून {n} सेशन दूर. जा, पूर्ण करा."],
      ["Workout {target} is {n} away. Nobody gets there by accident.", "{target}वाँ वर्कआउट {n} दूर। वहाँ कोई संयोग से नहीं पहुँचता।", "{target}वं वर्कआउट {n} दूर. तिथे कोणी योगायोगाने पोहोचत नाही."],
    ],
    funny: [
      ["{n} to go till {target}. Cake is not mandatory.", "{target} तक {n} बाकी। केक ज़रूरी नहीं।", "{target} पर्यंत {n} बाकी. केक सक्तीचा नाही."],
      ["Your {target}th workout is warming up.", "आपका {target}वाँ वर्कआउट वार्म-अप कर रहा है।", "तुमचं {target}वं वर्कआउट वॉर्म-अप करतंय."],
    ],
    numbers: [["Workouts: {n} to {target}.", "वर्कआउट: {target} तक {n}।", "वर्कआउट: {target} पर्यंत {n}."]],
  },
  gym: {
    gentle: [
      ["{title} today. Just get as far as the first set.", "आज {title}। बस पहले सेट तक पहुँचें।", "आज {title}. फक्त पहिल्या सेटपर्यंत पोहोचा."],
      ["{title} is on. You'll feel better after.", "आज {title} है। बाद में अच्छा लगेगा।", "आज {title} आहे. नंतर बरं वाटेल."],
      ["One session, your pace: {title}.", "एक सेशन, आपकी रफ़्तार: {title}।", "एक सेशन, तुमचा वेग: {title}."],
      ["Future you will thank you for {title}.", "{title} के लिए कल वाले आप धन्यवाद देंगे।", "{title} साठी उद्याचे तुम्ही आभार मानतील."],
    ],
    straight: [
      ["{title} day. Decide the time now, not later.", "{title} का दिन। समय अभी तय करें, बाद में नहीं।", "{title} चा दिवस. वेळ आत्ताच ठरवा, नंतर नाही."],
      ["You planned {title}. Keep your word.", "आपने {title} तय किया था। बात रखिए।", "तुम्ही {title} ठरवलं होतं. शब्द पाळा."],
      ["Motivation is optional. {title} isn't today.", "मन होना ज़रूरी नहीं। आज {title} ज़रूरी है।", "मूड ऐच्छिक. आज {title} नाही."],
      ["Shoes on. {title}. Argue later.", "जूते पहनें। {title}। बहस बाद में।", "बूट घाला. {title}. वाद नंतर."],
    ],
    funny: [
      ["{title} today. Resistance is, literally, the point.", "आज {title}। प्रतिरोध ही तो मक़सद है।", "आज {title}. विरोध हाच तर मुद्दा."],
      ["The gym is open and so is your excuse folder. Pick the gym.", "जिम खुला है और बहानों की फ़ाइल भी। जिम चुनें।", "जिम उघडं आहे आणि सबबींची फाईलही. जिम निवडा."],
      ["{title}: because carrying groceries should be easy.", "{title}: ताकि सब्ज़ी का थैला हल्का लगे।", "{title}: म्हणजे भाजीची पिशवी हलकी वाटेल."],
      ["Today's forecast: {title}, with a chance of soreness.", "आज का अनुमान: {title}, दर्द की संभावना के साथ।", "आजचा अंदाज: {title}, अंग दुखण्याची शक्यता."],
    ],
    numbers: [["Today: {title}. Week so far: {week}.", "आज: {title}। हफ़्ते में अब तक: {week}।", "आज: {title}. आठवड्यात आतापर्यंत: {week}."]],
  },
  walk: {
    gentle: [
      ["A walk today. Fresh air does half the work.", "आज टहलना है। ताज़ी हवा आधा काम कर देती है।", "आज चालायचं. मोकळी हवा अर्धं काम करते."],
      ["Small steps, truly. Ten minutes is a start.", "छोटे कदम, सचमुच। दस मिनट से शुरुआत।", "खरंच छोटी पावलं. दहा मिनिटांनी सुरुवात."],
      ["Walk day. Take someone along if you can.", "टहलने का दिन। हो सके तो किसी को साथ लें।", "चालण्याचा दिवस. जमल्यास कोणाला सोबत घ्या."],
    ],
    straight: [
      ["Walk after a meal. It's the easiest win on the plan.", "खाने के बाद टहलें। प्लान की सबसे आसान जीत।", "जेवणानंतर चाला. प्लॅनमधला सगळ्यात सोपा विजय."],
      ["Your steps don't walk themselves. Book the time.", "कदम खुद नहीं चलते। समय तय करें।", "पावलं आपोआप पडत नाहीत. वेळ ठरवा."],
      ["One phone call, on your feet. Do that today.", "एक फ़ोन कॉल चलते हुए। आज यही करें।", "एक फोन चालत चालत. आज हे करा."],
    ],
    funny: [
      ["Walk day. The chair needs some time alone.", "टहलने का दिन। कुर्सी को अकेला वक़्त चाहिए।", "चालण्याचा दिवस. खुर्चीला एकांत हवाय."],
      ["Your legs would like to be used for their intended purpose.", "आपके पैर अपने असली काम में लगना चाहते हैं।", "तुमच्या पायांना त्यांच्या खऱ्या कामाला लागायचंय."],
      ["Step counter is bored. Entertain it.", "स्टेप काउंटर ऊब गया है। उसका मन बहलाइए।", "स्टेप काउंटर कंटाळलाय. त्याची करमणूक करा."],
    ],
    numbers: [["Walk day. Steps so far: {steps}.", "टहलने का दिन। अब तक कदम: {steps}।", "चालण्याचा दिवस. आतापर्यंत पावलं: {steps}."]],
  },
  rest: {
    gentle: [
      ["Rest day. You've earned a slow one.", "आराम का दिन। धीमा दिन आपका हक़ है।", "विश्रांतीचा दिवस. निवांतपणा कमावलाय."],
      ["Recovery is part of the plan, not a break from it.", "रिकवरी प्लान का हिस्सा है, छुट्टी नहीं।", "रिकव्हरी हा प्लॅनचाच भाग आहे, सुट्टी नाही."],
      ["Stretch a little, sleep early. That's today.", "थोड़ा स्ट्रेच, जल्दी नींद। आज बस इतना।", "थोडं स्ट्रेच, लवकर झोप. आज एवढंच."],
    ],
    straight: [
      ["Rest day. Muscle is built today, not yesterday.", "आराम का दिन। मांसपेशी आज बनती है, कल नहीं।", "विश्रांती. स्नायू आज तयार होतात, काल नाही."],
      ["No session. Protein and sleep still count.", "सेशन नहीं। प्रोटीन और नींद फिर भी ज़रूरी।", "सेशन नाही. प्रोटीन आणि झोप तरीही महत्त्वाचे."],
      ["Rest properly so the next one is strong.", "ठीक से आराम करें ताकि अगला सेशन दमदार हो।", "नीट विश्रांती घ्या म्हणजे पुढचं सेशन दमदार."],
    ],
    funny: [
      ["Rest day. Napping is officially training.", "आराम का दिन। झपकी अब आधिकारिक ट्रेनिंग है।", "विश्रांती. डुलकी आता अधिकृत ट्रेनिंग आहे."],
      ["Today's workout: not working out. Nail it.", "आज का वर्कआउट: वर्कआउट न करना। कमाल कर दीजिए।", "आजचं वर्कआउट: वर्कआउट न करणं. जमवाच."],
      ["Your muscles are in a meeting. Do not disturb.", "आपकी मांसपेशियाँ मीटिंग में हैं। परेशान न करें।", "तुमचे स्नायू मीटिंगमध्ये आहेत. त्रास देऊ नका."],
    ],
    numbers: [["Rest day. Week so far: {week}.", "आराम का दिन। हफ़्ते में अब तक: {week}।", "विश्रांती. आठवड्यात आतापर्यंत: {week}."]],
  },
  generic: {
    gentle: [
      ["One good choice today is plenty.", "आज एक अच्छा चुनाव काफ़ी है।", "आज एक चांगली निवड पुरेशी आहे."],
      ["You don't have to be perfect. Just keep coming back.", "परफ़ेक्ट होना ज़रूरी नहीं। बस लौटते रहें।", "परफेक्ट असायची गरज नाही. फक्त परत येत राहा."],
      ["Water first. The rest gets easier.", "पहले पानी। बाकी आसान हो जाता है।", "आधी पाणी. बाकी सोपं होतं."],
      ["Be on your own side today.", "आज अपने साथ रहिए।", "आज स्वतःच्या बाजूने राहा."],
      ["Start with the easiest thing on your list.", "सूची के सबसे आसान काम से शुरू करें।", "यादीतल्या सगळ्यात सोप्या गोष्टीपासून सुरू करा."],
      ["Kind to yourself and still moving.", "खुद से नरमी, और चलते रहना।", "स्वतःशी सौम्य, आणि तरीही पुढे."],
      ["Yesterday is done. Today is fresh.", "कल बीत गया। आज नया है।", "काल संपला. आज नवा आहे."],
      ["A slow day still counts if you show up.", "धीमा दिन भी गिना जाता है, बस आइए।", "हळू दिवसही धरला जातो, फक्त हजर राहा."],
      ["Eat something good for yourself today.", "आज अपने लिए कुछ अच्छा खाइए।", "आज स्वतःसाठी काहीतरी चांगलं खा."],
      ["Early to bed is a win too.", "जल्दी सोना भी एक जीत है।", "लवकर झोपणंही एक विजयच."],
    ],
    straight: [
      ["Today is one of the days that adds up.", "आज भी जुड़ने वाले दिनों में से एक है।", "आजचा दिवसही मोजल्या जाणाऱ्यांपैकी आहे."],
      ["Pick the first task and do it now.", "पहला काम चुनें और अभी करें।", "पहिलं काम निवडा आणि आत्ताच करा."],
      ["Results follow the boring days.", "नतीजे साधारण दिनों से आते हैं।", "निकाल साध्या दिवसांतूनच येतात."],
      ["Log it honestly. You can't steer what you don't see.", "ईमानदारी से दर्ज करें। जो दिखता नहीं, उसे सुधार नहीं सकते।", "प्रामाणिकपणे नोंदवा. जे दिसत नाही ते सुधारता येत नाही."],
      ["Don't negotiate with yourself today.", "आज खुद से मोलभाव मत कीजिए।", "आज स्वतःशी घासाघीस नको."],
      ["Do it before the day gets busy.", "दिन व्यस्त होने से पहले कर लें।", "दिवस धावपळीचा होण्याआधी करून टाका."],
      ["One skipped day is nothing. Don't make it two.", "एक दिन छूटना कुछ नहीं। दो मत होने दीजिए।", "एक दिवस चुकणं काही नाही. दोन होऊ देऊ नका."],
      ["You know the plan. Follow it for one day.", "प्लान आपको पता है। बस आज निभाइए।", "प्लॅन माहीत आहे. फक्त आज पाळा."],
      ["Kitchen, then phone. In that order.", "पहले रसोई, फिर फ़ोन।", "आधी स्वयंपाकघर, मग फोन."],
      ["What you do tonight shows up tomorrow.", "आज रात का किया कल दिखता है।", "आज रात्री केलेलं उद्या दिसतं."],
    ],
    funny: [
      ["New day, same you, slightly better snacks.", "नया दिन, वही आप, नाश्ता थोड़ा बेहतर।", "नवा दिवस, तेच तुम्ही, खाऊ थोडा बरा."],
      ["Small effort now, smug later.", "अभी थोड़ी मेहनत, बाद में इतराना।", "आत्ता थोडे कष्ट, नंतर तोरा."],
      ["Adulting tip: drink the water.", "समझदारी की बात: पानी पी लीजिए।", "शहाणपणाचा सल्ला: पाणी प्या."],
      ["Be the reason your tracker is surprised.", "ऐसा करें कि आपका ट्रैकर चौंक जाए।", "तुमचा ट्रॅकर चकित होईल असं करा."],
      ["Your couch will survive without you.", "आपका सोफ़ा आपके बिना भी जी लेगा।", "तुमचा सोफा तुमच्याशिवाय जगेल."],
      ["Today's cheat code: go to bed on time.", "आज का चीट कोड: समय पर सोना।", "आजचा चीट कोड: वेळेवर झोप."],
      ["The biscuits are not part of the plan. They know it.", "बिस्कुट प्लान में नहीं हैं। उन्हें पता है।", "बिस्किटं प्लॅनमध्ये नाहीत. त्यांना माहीत आहे."],
      ["Main character energy starts with breakfast.", "हीरो वाली शुरुआत नाश्ते से।", "हिरो होण्याची सुरुवात नाश्त्यापासून."],
      ["Do it for the plot.", "कहानी के लिए ही कर लीजिए।", "कथेसाठी तरी करा."],
      ["Stretch like a cat. Commit like a dog.", "बिल्ली जैसा स्ट्रेच, कुत्ते जैसी लगन।", "मांजरासारखं स्ट्रेच, कुत्र्यासारखी निष्ठा."],
    ],
    numbers: [["This week: {week} workouts.", "इस हफ़्ते: {week} वर्कआउट।", "या आठवड्यात: {week} वर्कआउट."]],
  },
  // Reminders. {detail} lines are written by the reminder; these are the headings and nudges around it.
  remindWalk: {
    gentle: [["A short walk?", "थोड़ा टहलें?", "थोडं चालूया?"], ["Fresh air time", "ताज़ी हवा का समय", "मोकळ्या हवेची वेळ"], ["Your walk is here", "टहलने का समय", "चालण्याची वेळ"]],
    straight: [["Walk now", "अभी टहलें", "आता चाला"], ["On your feet", "उठिए", "उठा"], ["This is your walk slot", "यह टहलने का समय है", "ही चालण्याची वेळ"]],
    funny: [["Legs, assemble", "पैरों, तैयार हो जाओ", "पायांनो, सज्ज व्हा"], ["The chair can wait", "कुर्सी इंतज़ार कर लेगी", "खुर्ची वाट पाहील"], ["Walkies", "चलो घूमने", "चला फिरायला"]],
    numbers: [["Walk", "टहलना", "चालणं"]],
  },
  remindWorkout: {
    gentle: [["Ready when you are", "जब आप तैयार हों", "तुम्ही तयार असाल तेव्हा"], ["Time to get ready", "तैयार होने का समय", "तयार व्हायची वेळ"], ["A session for you", "आपके लिए एक सेशन", "तुमच्यासाठी एक सेशन"]],
    straight: [["Keep the appointment", "अपना वादा निभाएँ", "ठरलेली वेळ पाळा"], ["Get your shoes", "जूते पहनिए", "बूट घाला"], ["No debate, just start", "बहस नहीं, शुरू करें", "वाद नको, सुरू करा"]],
    funny: [["The weights miss you", "वज़न आपको याद कर रहे हैं", "वजनं तुमची आठवण काढतायत"], ["Sweat o'clock", "पसीने का समय", "घाम गाळायची वेळ"], ["Excuses are closed today", "आज बहाने बंद हैं", "आज सबबी बंद"]],
    numbers: [["Workout", "वर्कआउट", "वर्कआउट"]],
  },
  remindProtein: {
    gentle: [["Dinner can cover it: dal, paneer, eggs or curd.", "रात के खाने में हो जाएगा: दाल, पनीर, अंडे या दही।", "रात्रीच्या जेवणात जमेल: डाळ, पनीर, अंडी किंवा दही."], ["A bowl of curd is a kind start.", "एक कटोरी दही से अच्छी शुरुआत।", "वाटीभर दह्याने छान सुरुवात."]],
    straight: [["Decide dinner around protein.", "रात का खाना प्रोटीन से तय करें।", "रात्रीचं जेवण प्रोटीनभोवती ठरवा."], ["Two eggs or 100 g paneer. Pick one.", "दो अंडे या 100 g पनीर। एक चुनें।", "दोन अंडी किंवा 100 g पनीर. एक निवडा."]],
    funny: [["Somewhere, a paneer is waiting for its moment.", "कहीं एक पनीर अपने मौके का इंतज़ार कर रहा है।", "कुठेतरी पनीर आपल्या संधीची वाट पाहतंय."], ["Dal has entered the chat.", "दाल भी बातचीत में आ गई है।", "डाळ चर्चेत आली आहे."]],
    numbers: [["Dinner: dal, paneer, eggs, chicken or curd.", "रात का खाना: दाल, पनीर, अंडे, चिकन या दही।", "रात्रीचं जेवण: डाळ, पनीर, अंडी, चिकन किंवा दही."]],
  },
} as const satisfies Record<string, ByVoice>;

export type Situation = keyof typeof LINES;
