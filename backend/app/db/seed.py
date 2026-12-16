from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ContentPack, PromptItem, WordPair

WORD_PAIR_PACKS: list[dict] = [
    {
        "slug": "bd-food-classics",
        "game_type": "word_pairs",
        "title_en": "Deshi Food & Street Snacks",
        "title_bn": "দেশি খাবার ও স্ট্রিট ফুড",
        "description_en": "Beloved Bangladeshi dishes, fruits, sweets, and iconic street snacks.",
        "description_bn": "বাংলাদেশের জনপ্রিয় খাবার, ফল, মিষ্টি ও স্ট্রিট ফুড।",
        "cultural_mode": "family_friendly",
        "pairs": [
            ("Bangladeshi Fruits", "দেশি ফল", "Mango", "আম", ["aam", "am", "mango"], "Jackfruit", "কাঁঠাল", "easy"),
            ("Feast Dishes", "দাওয়াতের খাবার", "Kacchi Biryani", "কাচ্চি বিরিয়ানি", ["kacchi", "kacchi biriyani", "biryani"], "Tehari", "তেহারি", "easy"),
            ("Street Food", "স্ট্রিট ফুড", "Fuchka", "ফুচকা", ["fuchka", "phuchka", "fuska"], "Chotpoti", "চটপটি", "easy"),
            ("Bangladeshi Fish", "মাছ", "Hilsa", "ইলিশ", ["ilish", "hilsha", "hilsa"], "Rui Fish", "রুই মাছ", "easy"),
            ("Sweets", "মিষ্টি", "Mishti Doi", "মিষ্টি দই", ["doi", "mishti doi", "bogurar doi"], "Roshogolla", "রসগোল্লা", "easy"),
            ("Rainy Day Food", "বৃষ্টির দিনের খাবার", "Bhuna Khichuri", "ভুনা খিচুড়ি", ["khichuri", "bhuna khichuri"], "Polao", "পোলাও", "easy"),
            ("Tea Snacks", "নাস্তা", "Singara", "সিঙ্গারা", ["singara", "shingara"], "Samosa", "সমুচা", "easy"),
            ("Festive Sweets", "উৎসবের মিষ্টি", "Jilapi", "জিলাপি", ["jilapi", "jalebi"], "Pitha", "পিঠা", "easy"),
            ("Drinks", "পানীয়", "Milk Tea", "দুধ চা", ["cha", "chai", "dudh cha", "tea"], "Cold Coffee", "কোল্ড কফি", "easy"),
            ("Festive Drinks", "দাওয়াতের পানীয়", "Borhani", "বোরহানি", ["borhani"], "Lassi", "লাচ্ছি", "medium"),
            ("Breakfast", "সকালের নাস্তা", "Paratha", "পরোটা", ["parata", "porota", "paratha"], "Luchi", "লুচি", "medium"),
            ("Iftar & Evening", "সন্ধ্যার খাবার", "Haleem", "হালিম", ["halim", "haleem"], "Nihari", "নেহারি", "medium"),
            ("Traditional Meals", "ঐতিহ্যবাহী খাবার", "Panta Bhat", "পান্তা ভাত", ["panta", "panta bhat"], "Fried Rice", "ফ্রাইড রাইস", "medium"),
            ("Meat Dishes", "মাংসের পদ", "Kala Bhuna", "কালাভুনা", ["kalabhuna", "kala bhuna"], "Beef Rezala", "গরুর রেজালা", "hard"),
            ("Comfort Food", "ঘরোয়া খাবার", "Aloo Bhorta", "আলু ভর্তা", ["alu bhorta", "aloo bhorta", "bhorta"], "Begun Bhorta", "বেগুন ভর্তা", "medium"),
            ("Dessert", "ডেজার্ট", "Payesh", "পায়েস", ["payesh", "payes"], "Firni", "ফিরনি", "hard"),
            ("Sweet Shop", "মিষ্টির দোকান", "Rasmalai", "রসমালাই", ["roshmalai", "rasmalai"], "Chomchom", "চমচম", "medium"),
            ("Iftar", "ইফতার", "Piyaju", "পিঁয়াজু", ["piyaju", "peyaju"], "Beguni", "বেগুনি", "easy"),
        ],
    },
    {
        "slug": "bd-places-travel",
        "game_type": "word_pairs",
        "title_en": "Bangladesh Places & Hangouts",
        "title_bn": "বাংলাদেশের জায়গা ও আড্ডা",
        "description_en": "Iconic tourist spots, Dhaka landmarks, and classic Bangladeshi rides.",
        "description_bn": "দেশের জনপ্রিয় ভ্রমণ স্থান, ঢাকার ল্যান্ডমার্ক ও চেনা বাহন।",
        "cultural_mode": "general_bd",
        "pairs": [
            ("Beach Trips", "সমুদ্র ভ্রমণ", "Cox's Bazar", "কক্সবাজার", ["coxs bazar", "coxsbazar", "cox bazar"], "Saint Martin", "সেন্টমার্টিন", "easy"),
            ("Nature", "প্রকৃতি", "Sundarbans", "সুন্দরবন", ["sundarban", "sundarbans"], "Bandarban", "বান্দরবান", "easy"),
            ("Hill Trips", "পাহাড় ভ্রমণ", "Sajek Valley", "সাজেক ভ্যালি", ["sajek", "sajek valley"], "Sylhet", "সিলেট", "easy"),
            ("Dhaka Campus", "ঢাকার ক্যাম্পাস", "TSC", "টিএসসি", ["tsc"], "Curzon Hall", "কার্জন হল", "medium"),
            ("Dhaka Hangouts", "ঢাকার আড্ডা", "Hatirjheel", "হাতিরঝিল", ["hatirjheel", "hatirjhil"], "Dhanmondi Lake", "ধানমন্ডি লেক", "medium"),
            ("Heritage", "ঐতিহ্য", "Lalbagh Fort", "লালবাগ কেল্লা", ["lalbagh", "lalbag", "lalbagh kella"], "Ahsan Manzil", "আহসান মঞ্জিল", "medium"),
            ("Landmarks", "স্থাপনা", "Padma Bridge", "পদ্মা সেতু", ["padma bridge", "padma setu"], "Jamuna Bridge", "যমুনা সেতু", "easy"),
            ("Transport", "যানবাহন", "Rickshaw", "রিকশা", ["rickshaw", "riksha"], "CNG", "সিএনজি", "easy"),
            ("Long Journeys", "দূরের যাত্রা", "Launch", "লঞ্চ", ["launch", "lonch"], "Train", "ট্রেন", "easy"),
            ("Shopping", "শপিং", "New Market", "নিউ মার্কেট", ["new market", "newmarket"], "Bashundhara City", "বসুন্ধরা সিটি", "medium"),
            ("Home Hangout", "বাসার আড্ডা", "Rooftop", "ছাদ", ["chad", "chhad", "rooftop", "roof"], "Balcony", "বারান্দা", "easy"),
            ("Travel", "ভ্রমণ", "Tea Garden", "চা বাগান", ["cha bagan", "tea garden"], "Mustard Field", "সরিষা ক্ষেত", "hard"),
            ("Water Trips", "জলভ্রমণ", "Tanguar Haor", "টাঙ্গুয়ার হাওর", ["tanguar haor", "haor"], "Kuakata", "কুয়াকাটা", "hard"),
            ("Dhaka Areas", "ঢাকার এলাকা", "Gulshan", "গুলশান", ["gulshan"], "Banani", "বনানী", "medium"),
            ("Family Trips", "পারিবারিক ভ্রমণ", "Village Home", "গ্রামের বাড়ি", ["gramer bari", "village", "village home"], "Resort", "রিসোর্ট", "easy"),
        ],
    },
    {
        "slug": "eid-wedding-vibes",
        "game_type": "word_pairs",
        "title_en": "Eid, Wedding & Holud",
        "title_bn": "ঈদ, বিয়ে ও গায়ে হলুদ",
        "description_en": "Festive traditions, outfits, gifts, and glorious wedding chaos.",
        "description_bn": "ঈদ, বিয়ে আর গায়ে হলুদের মজার সব ঐতিহ্য ও আয়োজন।",
        "cultural_mode": "eid_gathering",
        "pairs": [
            ("Eid Tradition", "ঈদের আনন্দ", "Salami", "সালামি", ["salami", "eidi"], "Eid Gift", "ঈদের উপহার", "easy"),
            ("Wedding Events", "বিয়ের অনুষ্ঠান", "Gaye Holud", "গায়ে হলুদ", ["holud", "gaye holud"], "Walima", "বউভাত", "easy"),
            ("Festive Wear", "উৎসবের পোশাক", "Panjabi", "পাঞ্জাবি", ["panjabi", "punjabi"], "Sherwani", "শেরওয়ানি", "easy"),
            ("Festive Wear", "উৎসবের পোশাক", "Saree", "শাড়ি", ["shari", "saree", "sari"], "Lehenga", "লেহেঙ্গা", "easy"),
            ("Decoration", "সাজসজ্জা", "Mehndi", "মেহেদি", ["mehedi", "mehndi", "henna"], "Alta", "আলতা", "medium"),
            ("Eid Moments", "ঈদের মুহূর্ত", "Chand Raat", "চাঁদরাত", ["chand raat", "chad raat"], "Eid Morning", "ঈদের সকাল", "medium"),
            ("Wedding Games", "বিয়ের মজা", "Gate Capture", "গেট ধরা", ["gate dhora", "gate capture"], "Shoe Hiding", "জুতা চুরি", "medium"),
            ("Festive Dessert", "ঈদের মিষ্টি", "Shemai", "সেমাই", ["semai", "shemai"], "Zarda", "জর্দা", "easy"),
            ("Wedding Decor", "বিয়ের সাজ", "Fairy Lights", "মরিচবাতি", ["morich bati", "fairy lights"], "Marigold Garland", "গাঁদা ফুলের মালা", "hard"),
            ("Celebration", "উৎসব", "Wedding Stage", "বিয়ের স্টেজ", ["stage", "wedding stage"], "Photo Booth", "ফটো বুথ", "medium"),
            ("Music", "সংগীত", "Dhol", "ঢোল", ["dhol"], "DJ Night", "ডিজে নাইট", "easy"),
            ("Gathering", "জমায়েত", "Daawat", "দাওয়াত", ["dawat", "daawat"], "Family Picnic", "পিকনিক", "easy"),
            ("People", "মানুষজন", "Matchmaker", "ঘটক", ["ghotok", "matchmaker"], "Wedding Photographer", "ফটোগ্রাফার", "hard"),
            ("Eid", "ঈদ", "Eidgah", "ঈদগাহ", ["eidgah"], "Mosque", "মসজিদ", "medium"),
            ("Outfits", "পোশাক", "Jamdani", "জামদানি", ["jamdani"], "Katan", "কাতান", "hard"),
        ],
    },
    {
        "slug": "everyday-addalife",
        "game_type": "word_pairs",
        "title_en": "Everyday Adda & Campus",
        "title_bn": "প্রতিদিনের আড্ডা ও ক্যাম্পাস",
        "description_en": "Cricket nights, campus panic, cousins' banter, and modern life.",
        "description_bn": "ক্রিকেট, ভার্সিটি, কাজিনস আড্ডা আর প্রতিদিনের মজার অভিজ্ঞতা।",
        "cultural_mode": "cousins_night",
        "pairs": [
            ("Sports", "খেলাধুলা", "Cricket", "ক্রিকেট", ["cricket"], "Football", "ফুটবল", "easy"),
            ("Daily Struggles", "দৈনন্দিন ঝামেলা", "Load-shedding", "লোডশেডিং", ["loadshedding", "load shedding", "current jawa"], "Traffic Jam", "ট্রাফিক জ্যাম", "easy"),
            ("Internet", "ইন্টারনেট", "Wi-Fi", "ওয়াই-ফাই", ["wifi", "wi-fi"], "Mobile Data", "মোবাইল ডাটা", "easy"),
            ("Campus", "ক্যাম্পাস", "Viva", "ভাইভা", ["viva"], "Presentation", "প্রেজেন্টেশন", "medium"),
            ("Messaging", "মেসেজিং", "WhatsApp", "হোয়াটসঅ্যাপ", ["whatsapp"], "Messenger", "মেসেঞ্জার", "easy"),
            ("Short Videos", "ভিডিও", "Reels", "রিলস", ["reels", "reel"], "TikTok", "টিকটক", "easy"),
            ("Board Games", "ইনডোর গেম", "Ludo", "লুডু", ["ludo", "ludu"], "Carrom", "ক্যারম", "easy"),
            ("Music", "আড্ডার গান", "Guitar", "গিটার", ["guitar"], "Ukulele", "ইউকুলেলে", "medium"),
            ("Weather", "আবহাওয়া", "Rainy Day", "বৃষ্টির দিন", ["bristi", "rainy day", "rain"], "Winter Morning", "শীতের সকাল", "easy"),
            ("Study Life", "পড়াশোনা", "Coaching", "কোচিং", ["coaching"], "Private Tutor", "প্রাইভেট টিউটর", "medium"),
            ("Sleep", "ঘুম", "Alarm Clock", "অ্যালার্ম", ["alarm", "alarm clock"], "Power Nap", "দুপুরের ঘুম", "medium"),
            ("Campus Stay", "থাকার জায়গা", "Hostel", "হল / হোস্টেল", ["hostel", "hall"], "Bachelor Mess", "মেস", "hard"),
            ("Social", "সম্পর্ক", "Best Friend", "বেস্ট ফ্রেন্ড", ["best friend", "bestie"], "Cousin", "কাজিন", "easy"),
            ("Parenting", "বাসার শাসন", "Ammu's Scolding", "আম্মুর বকুনি", ["ammur bokuni", "scolding"], "Abbu's Lecture", "আব্বুর লেকচার", "hard"),
            ("Gaming", "গেমিং", "PUBG", "পাবজি", ["pubg"], "Free Fire", "ফ্রি ফায়ার", "easy"),
        ],
    },
    {
        "slug": "world-knowledge-mix",
        "game_type": "word_pairs",
        "title_en": "World & Everyday Mix",
        "title_bn": "বিশ্ব ও দৈনন্দিন মিক্স",
        "description_en": "Balanced, familiar pairs across nature, places, sports, films, technology, and everyday life.",
        "description_bn": "প্রকৃতি, জায়গা, খেলাধুলা, সিনেমা, প্রযুক্তি ও দৈনন্দিন জীবনের পরিচিত শব্দ-জোড়া।",
        "cultural_mode": "family_friendly",
        "pairs": [
            ("Fruits", "ফল", "Banana", "কলা", ["banana", "kola"], "Papaya", "পেঁপে", "easy"),
            ("Animals", "প্রাণী", "Tiger", "বাঘ", ["tiger", "bagh"], "Lion", "সিংহ", "easy"),
            ("Food", "খাবার", "Tea", "চা", ["tea", "cha"], "Coffee", "কফি", "easy"),
            ("Countries", "দেশ", "Bangladesh", "বাংলাদেশ", ["bangladesh", "bd"], "Nepal", "নেপাল", "easy"),
            ("Cities", "শহর", "Dhaka", "ঢাকা", ["dhaka", "dhaka city"], "Chattogram", "চট্টগ্রাম", "easy"),
            ("Sports", "খেলাধুলা", "Cricket", "ক্রিকেট", ["cricket"], "Football", "ফুটবল", "easy"),
            ("Movies", "সিনেমা", "Titanic", "টাইটানিক", ["titanic"], "Avatar", "অ্যাভাটার", "medium"),
            ("Technology", "প্রযুক্তি", "Laptop", "ল্যাপটপ", ["laptop"], "Tablet", "ট্যাবলেট", "easy"),
            ("Professions", "পেশা", "Doctor", "ডাক্তার", ["doctor", "daktar"], "Teacher", "শিক্ষক", "easy"),
            ("Household Items", "ঘরের জিনিস", "Sofa", "সোফা", ["sofa"], "Armchair", "আরামকেদারা", "medium"),
            ("Famous Personalities", "বিখ্যাত ব্যক্তি", "Shakib Al Hasan", "সাকিব আল হাসান", ["shakib", "shakib al hasan"], "Tamim Iqbal", "তামিম ইকবাল", "medium"),
            ("General Knowledge", "সাধারণ জ্ঞান", "Moon", "চাঁদ", ["moon", "chand"], "Mars", "মঙ্গল", "medium"),
            ("Funny Words", "মজার শব্দ", "Ammu's Call", "আম্মুর ডাক", ["ammur dak", "ammus call"], "Abbu's Lecture", "আব্বুর লেকচার", "easy"),
        ],
    },
    {
        "slug": "bangladesh-special-words",
        "game_type": "word_pairs",
        "title_en": "Bangladesh Special",
        "title_bn": "বাংলাদেশ স্পেশাল",
        "description_en": "Local landmarks, culture, foods, and familiar Bangladeshi moments.",
        "description_bn": "বাংলাদেশের পরিচিত স্থাপনা, সংস্কৃতি, খাবার আর দৈনন্দিন মুহূর্ত।",
        "cultural_mode": "general_bd",
        "pairs": [
            ("Bangladesh Special", "বাংলাদেশ স্পেশাল", "Padma Bridge", "পদ্মা সেতু", ["padma bridge", "padma setu"], "Metro Rail", "মেট্রোরেল", "easy"),
            ("Bangladesh Special", "বাংলাদেশ স্পেশাল", "Pohela Boishakh", "পহেলা বৈশাখ", ["boishakh", "pahela baishakh"], "Ekushey February", "একুশে ফেব্রুয়ারি", "medium"),
            ("Bangladesh Special", "বাংলাদেশ স্পেশাল", "Sundarbans", "সুন্দরবন", ["sundarban", "sundarbans"], "Saint Martin's Island", "সেন্ট মার্টিন", "medium"),
            ("Bangladesh Special", "বাংলাদেশ স্পেশাল", "Rickshaw", "রিকশা", ["rickshaw", "riksha"], "CNG", "সিএনজি", "easy"),
            ("Bangladesh Special", "বাংলাদেশ স্পেশাল", "Fuchka", "ফুচকা", ["fuchka", "phuchka", "fuska"], "Chotpoti", "চটপটি", "easy"),
            ("Bangladesh Special", "বাংলাদেশ স্পেশাল", "Hilsa", "ইলিশ", ["ilish", "hilsha", "hilsa"], "Rui Fish", "রুই মাছ", "easy"),
            ("Funny Words", "মজার শব্দ", "Load-shedding", "লোডশেডিং", ["loadshedding", "load shedding", "current jawa"], "Traffic Jam", "ট্রাফিক জ্যাম", "easy"),
            ("Funny Words", "মজার শব্দ", "Gate Dhora", "গেট ধরা", ["gate dhora", "gate capture"], "Salami Bargain", "সালামির দরদাম", "medium"),
        ],
    },
]

PROMPT_PACKS: list[dict] = [
    {
        "slug": "tod-family-friendly",
        "game_type": "truth_or_dare",
        "title_en": "Family-Friendly Truth or Dare",
        "title_bn": "পরিবার-বান্ধব ট্রুথ অর ডেয়ার",
        "description_en": "Clean, hilarious truths and dares everyone from younger cousins to elders can enjoy.",
        "description_bn": "ছোট-বড় সবাই মিলে খেলার মতো মজার ও ভদ্র ট্রুথ অর ডেয়ার।",
        "cultural_mode": "family_friendly",
        "items": [
            ("truth", "What is the funniest excuse you ever gave to skip school or a family chore?", "স্কুল বা বাসার কাজ ফাঁকি দেওয়ার জন্য তোমার দেওয়া সবচেয়ে মজার অজুহাত কী ছিল?", "mild"),
            ("truth", "Which dish cooked by someone in this family could you eat every single day?", "পরিবারের কার হাতের কোন রান্না তুমি প্রতিদিন খেতে পারবে?", "mild"),
            ("truth", "What childhood cartoon or Bangla natok do you still secretly enjoy?", "ছোটবেলার কোন কার্টুন বা বাংলা নাটক তুমি এখনো গোপনে দেখো?", "mild"),
            ("truth", "Have you ever pretended to be asleep when guests arrived at home?", "বাসায় মেহমান এলে কি কখনো ঘুমানোর ভান করে থেকেছো?", "mild"),
            ("truth", "Who in this room takes the longest time to get ready?", "এই ঘরে সাজগোজ করতে সবচেয়ে বেশি সময় কে নেয়?", "mild"),
            ("truth", "What was the most embarrassing thing you broke at home and blamed on someone else?", "বাসায় কোন জিনিসটা ভেঙে অন্য কারো ঘাড়ে দোষ চাপিয়েছিলে?", "fun"),
            ("truth", "If you won 10 lakh taka tomorrow, what is the very first silly thing you would buy?", "কাল ১০ লাখ টাকা জিতলে প্রথম কোন অদ্ভুত জিনিসটা কিনবে?", "mild"),
            ("dare", "Act like a dramatic Dhaka bus conductor calling out stops for 15 seconds!", "১৫ সেকেন্ডের জন্য ঢাকার বাসের কন্ডাক্টরের মতো স্টপেজের নাম ডেকে দেখাও!", "mild"),
            ("dare", "Sing two lines of your favorite Bangla song in an opera voice.", "তোমার পছন্দের কোনো বাংলা গানের দুই লাইন অপেরা স্টাইলে গেয়ে শোনাও।", "mild"),
            ("dare", "Give a 20-second cricket commentary on the person sitting to your right drinking water or smiling.", "তোমার ডান পাশের মানুষটাকে নিয়ে ২০ সেকেন্ড দারুণ ক্রিকেট কমেন্ট্রি দাও!", "mild"),
            ("dare", "Speak only in pure shuddho Bangla (no English words at all!) until your next turn.", "তোমার পরের পালা আসা পর্যন্ত কোনো ইংরেজি শব্দ ছাড়া শুদ্ধ বাংলায় কথা বলো!", "fun"),
            ("dare", "Do a dramatic TV serial slow-motion shocked reaction three times in a row.", "টিভি সিরিয়ালের মতো স্লো-মোশনে পরপর তিনবার চমকে যাওয়ার অভিনয় করো।", "mild"),
            ("dare", "Balance a cushion or book on your head and walk across the room like a runway model.", "মাথায় বালিশ বা বই রেখে র‍্যাম্প মডেলের মতো ঘর ঘুরে আসো।", "mild"),
            ("dare", "Compliment every single person in the room in 20 seconds without repeating an adjective.", "কোনো বিশেষণ রিপিট না করে ২০ সেকেন্ডে ঘরের সবার প্রশংসা করো।", "mild"),
        ],
    },
    {
        "slug": "tod-eid-gathering",
        "game_type": "truth_or_dare",
        "title_en": "Eid Adda Truth or Dare",
        "title_bn": "ঈদ আড্ডা ট্রুথ অর ডেয়ার",
        "description_en": "Salami confessions, Chand Raat chaos, and festive dares for Eid night.",
        "description_bn": "সালামি, চাঁদরাত আর ঈদের দাওয়াতের মজার সব চ্যালেঞ্জ।",
        "cultural_mode": "eid_gathering",
        "items": [
            ("truth", "How much Salami have you collected this Eid—be honest!", "এই ঈদে মোট কত টাকা সালামি জমিয়েছো—সত্যি করে বলো!", "mild"),
            ("truth", "Who in the family gives the best Salami, and who always dodges with excuses?", "পরিবারে সবচেয়ে ভালো সালামি কে দেয়, আর কে সবচেয়ে বেশি ফাঁকি দেয়?", "fun"),
            ("truth", "Have you ever worn the same Eid outfit twice and claimed it was new?", "কখনো কি পুরনো পাঞ্জাবি বা জামা পরে নতুন বলে চালিয়ে দিয়েছো?", "fun"),
            ("truth", "Which Eid food are you secretly tired of eating by Day 3?", "ঈদের তিন নম্বর দিনে কোন খাবারটা দেখলে আর খেতে ইচ্ছে করে না?", "mild"),
            ("truth", "What is the funniest thing that ever happened to you on Chand Raat?", "চাঁদরাতে তোমার সাথে ঘটা সবচেয়ে মজার ঘটনা কী?", "mild"),
            ("truth", "Who takes the most Eid outfit photos before letting anyone eat?", "খাওয়ার আগে ঈদের পোশাকে সবচেয়ে বেশি ছবি কে তোলে?", "mild"),
            ("dare", "Do a grand royal Salam to the youngest person in the room and ask them for Salami.", "ঘরের সবচেয়ে ছোটজনকে রাজকীয় সালাম দিয়ে তার কাছে সালামি চাও!", "mild"),
            ("dare", "Invent a 15-second Eid TV commercial selling Shemai or Kacchi.", "সেমাই বা কাচ্চি বিক্রির জন্য ১৫ সেকেন্ডের একটি ঈদ বিজ্ঞাপন করে দেখাও।", "fun"),
            ("dare", "Pose for a dramatic Eid magazine cover photo using whatever prop is closest to you.", "হাতের কাছের যেকোনো জিনিস নিয়ে ঈদ ম্যাগাজিনের কভার পোজ দাও।", "mild"),
            ("dare", "Mimic how your favorite uncle or aunt greets guests on Eid morning.", "ঈদের সকালে কোনো মামা-চাচা বা খালা-ফুফু যেভাবে মেহমান আপ্যায়ন করেন তা নকল করো।", "fun"),
            ("dare", "Try to say 'Kacha papita paka papita' five times fast without messing up!", "পাঁচবার দ্রুত 'কাঁচা পেঁপে পাকা পেঁপে' বলো, ভুল করা যাবে না!", "mild"),
            ("dare", "Rate everyone's Eid outfit in the room like a celebrity fashion judge in 20 seconds.", "ফ্যাশন বিচারকের মতো ২০ সেকেন্ডে ঘরের সবার ঈদের সাজকে নম্বর দাও!", "fun"),
        ],
    },
    {
        "slug": "tod-wedding-holud",
        "game_type": "truth_or_dare",
        "title_en": "Wedding & Holud Night",
        "title_bn": "বিয়ে ও গায়ে হলুদ স্পেশাল",
        "description_en": "Dance-floor dares, gate-dhora secrets, and wedding drama prompts.",
        "description_bn": "নাচের চ্যালেঞ্জ, গেট ধরা আর বিয়েবাড়ির মজার সব ট্রুথ অর ডেয়ার।",
        "cultural_mode": "wedding_holud",
        "items": [
            ("truth", "Which cousin in this room will have the biggest, wildest wedding?", "এই ঘরের কোন কাজিনের বিয়েটা সবচেয়ে ধুমধাম করে হবে বলে মনে হয়?", "mild"),
            ("truth", "Have you ever gone to a wedding purely for the Kacchi and Borhani?", "কখনো কি শুধু কাচ্চি আর বোরহানির লোভে কোনো বিয়েতে গিয়েছো?", "mild"),
            ("truth", "Who in this group would be the worst at negotiating Gate Dhora money?", "গেট ধরার টাকা আদায়ে এই গ্রুপের কে সবচেয়ে কাঁচা হবে?", "fun"),
            ("truth", "What is your secret go-to move when dragged onto the Holud dance floor?", "হলুদের স্টেজে জোর করে তুললে তোমার গোপন ড্যান্স স্টেপ কী?", "mild"),
            ("truth", "Have aunties ever asked you 'Tumi kobe biye korba?' and what was your funniest reply?", "আন্টিরা 'তুমি কবে বিয়ে করবে?' জিজ্ঞেস করলে তোমার দেওয়া সবচেয়ে মজার উত্তর কী ছিল?", "fun"),
            ("truth", "Which person here would cry first at a cousin's wedding?", "কাজিনের বিয়েতে এই ঘরের কে সবার আগে কেঁদে ফেলবে?", "mild"),
            ("dare", "Show off your signature 10-second Gaye Holud dance step right now!", "এখনই ১০ সেকেন্ডের জন্য তোমার সিগনেচার গায়ে হলুদ ড্যান্স করে দেখাও!", "fun"),
            ("dare", "Act out the Groom's side vs Bride's side arguing at the wedding gate!", "বরপক্ষ আর কনেপক্ষের গেট ধরার তর্ক একা অভিনয় করে দেখাও!", "fun"),
            ("dare", "Give an emotional 15-second wedding toast to the person sitting across from you.", "সামনে বসে থাকা মানুষটির জন্য ১৫ সেকেন্ডের আবেগঘন বিয়ের শুভেচ্ছা ভাষণ দাও।", "mild"),
            ("dare", "Imitate a wedding photographer telling a shy couple to smile and look romantic.", "লজ্জাবতী বর-কনেকে পোজ দেওয়ানো বিয়ের ফটোগ্রাফারের অভিনয় করো!", "fun"),
            ("dare", "Do a dramatic slow walk while everyone claps like you're entering the wedding stage.", "সবার হাততালির মাঝে বিয়ের স্টেজে ঢোকার মতো রাজকীয় এন্ট্রি নাও!", "mild"),
            ("dare", "Hum a classic Bangla wedding song and make the room guess it within 15 seconds.", "কোনো জনপ্রিয় বিয়ের গান গুনগুন করো আর সবাইকে ১৫ সেকেন্ডে চিনতে বলো।", "mild"),
        ],
    },
    {
        "slug": "tod-cousins-night",
        "game_type": "truth_or_dare",
        "title_en": "Cousins' Midnight Adda",
        "title_bn": "কাজিনস মিডনাইট আড্ডা",
        "description_en": "Late-night confessions, hilarious roasting, and bold cousin dares.",
        "description_bn": "রাত জাগা কাজিনস আড্ডার মজার স্বীকারোক্তি আর দারুণ সব চ্যালেঞ্জ।",
        "cultural_mode": "cousins_night",
        "items": [
            ("truth", "Who is your secret favorite cousin in this room—no diplomatic answers!", "এই ঘরের মধ্যে তোমার সবচেয়ে প্রিয় কাজিন কে—কূটনৈতিক উত্তর চলবে না!", "bold"),
            ("truth", "What is one secret you hid from your parents that your cousins still know?", "বাবা-মায়ের কাছ থেকে লুকানো কোন গোপন কথাটা শুধু কাজিনরা জানে?", "fun"),
            ("truth", "Who in this room is the most likely to snitch to Ammu by accident?", "ভুল করে আম্মুর কাছে সব কথা ফাঁস করে দেওয়ার চান্স কার সবচেয়ে বেশি?", "fun"),
            ("truth", "What is the weirdest midnight snack combination you genuinely love?", "রাত দুপুরে তোমার খাওয়া সবচেয়ে অদ্ভুত খাবারের কম্বিনেশন কী?", "mild"),
            ("truth", "Read out the last funny meme or Reel you sent in a group chat (or describe it!).", "গ্রুপ চ্যাটে শেষ কোন মজার মিম বা রিলস পাঠিয়েছিলে বলো!", "fun"),
            ("truth", "If this cousin group formed a cricket team, who would be captain and who would carry water?", "আমাদের কাজিনদের ক্রিকেট টিমে ক্যাপ্টেন কে হবে আর পানি কে টানবে?", "fun"),
            ("dare", "Let the group choose a funny nickname for you that everyone must call you for the next 3 rounds.", "সবাই মিলে তোমাকে একটা মজার ডাকনাম দেবে—পরের ৩ রাউন্ড ওই নামেই ডাকতে হবে!", "fun"),
            ("dare", "Do your best impression of another cousin in the room until someone guesses who it is.", "ঘরের অন্য কোনো কাজিনের নকল করো যতক্ষণ না কেউ চিনতে পারে!", "fun"),
            ("dare", "Speak in a dramatic Bangladeshi movie villain voice for your next two turns.", "পরের দুই পালা বাংলা সিনেমার ভিলেনের গলায় কথা বলো!", "fun"),
            ("dare", "Show the 5th photo in your phone gallery (skip if private, or describe it hilariously!).", "ফোনের গ্যালারির ৫ নম্বর ছবিটা দেখাও (ব্যক্তিগত হলে মজার করে বর্ণনা দাও)!", "bold"),
            ("dare", "Hold a completely straight face while the person to your left tries to make you laugh for 20 seconds.", "বাম পাশের মানুষ ২০ সেকেন্ড তোমাকে হাসানোর চেষ্টা করবে—একদম হাসা যাবে না!", "mild"),
            ("dare", "Create a 4-line rap about this cousin hangout right on the spot.", "আজকের কাজিনস আড্ডা নিয়ে তৎক্ষণাৎ ৪ লাইনের র‍্যাপ শোনাও!", "bold"),
        ],
    },
    {
        "slug": "tod-university-friends",
        "game_type": "truth_or_dare",
        "title_en": "University Adda Edition",
        "title_bn": "ভার্সিটি আড্ডা স্পেশাল",
        "description_en": "Proxy attendance tales, viva nightmares, canteen chaos, and bold dares.",
        "description_bn": "প্রক্সি অ্যাটেনডেন্স, ভাইভা আতঙ্ক আর ভার্সিটি ক্যান্টিনের আড্ডা।",
        "cultural_mode": "university_friends",
        "items": [
            ("truth", "What is the boldest excuse you ever emailed a professor for a late assignment?", "অ্যাসাইনমেন্ট দেরি করে জমা দেওয়ার জন্য স্যারকে দেওয়া সবচেয়ে সাহসী অজুহাত কী?", "fun"),
            ("truth", "Have you ever given proxy attendance and gotten caught—or almost caught?", "কখনো কি প্রক্সি দিতে গিয়ে ধরা পড়েছো বা একটুর জন্য বেঁচে গেছো?", "fun"),
            ("truth", "Who in this friend circle disappears the fastest when the canteen bill arrives?", "ক্যান্টিন বা রেস্টুরেন্টের বিল এলে এই গ্রুপের কে সবচেয়ে আগে গায়েব হয়?", "bold"),
            ("truth", "What is the lowest effort study session you pulled off the night before an exam?", "পরীক্ষার আগের রাতে সবচেয়ে কম পড়ে পাস করার গল্পটা শোনাও!", "mild"),
            ("truth", "Who in this group gives the best life advice while ignoring it themselves?", "কে সবাইকে দারুণ জীবন-উপদেশ দেয় কিন্তু নিজে একদমই মানে না?", "fun"),
            ("dare", "Deliver a confident 20-second university presentation on 'Why Sleeping in Class Is Science'.", "'ক্লাসে ঘুমানো কেন বিজ্ঞানসম্মত'—এই বিষয়ে ২০ সেকেন্ড কনফিডেন্ট প্রেজেন্টেশন দাও!", "fun"),
            ("dare", "Text 'Bhai 50 taka Bkash korbi?' or say it dramatically to the person across from you!", "সামনের বন্ধুর কাছে নাটকীয়ভাবে ৫০ টাকা ধার চাও যেন জরুরি বিপদ!", "fun"),
            ("dare", "Imitate your strictest teacher taking roll call for 15 seconds.", "তোমার সবচেয়ে কড়া শিক্ষকের মতো ১৫ সেকেন্ড রোল কল করে দেখাও।", "mild"),
            ("dare", "Try to convince the group in 20 seconds that you should be the next CR (Class Representative).", "২০ সেকেন্ডে সবাইকে বোঝাও কেন তোমাকে পরবর্তী সিআর বানানো উচিত!", "fun"),
            ("dare", "Speak only in dramatic English-Bangla corporate buzzwords until your next turn.", "পরের পালা পর্যন্ত শুধু ভারী কর্পোরেট আর বাংলিশ শব্দে কথা বলো!", "bold"),
        ],
    },
    {
        "slug": "mlt-bangladeshi-classics",
        "game_type": "most_likely_to",
        "title_en": "Bangladeshi Family & Cousins Classics",
        "title_bn": "বাংলাদেশি ফ্যামিলি ও কাজিনস স্পেশাল",
        "description_en": "The funniest, most relatable questions for every Bangladeshi hangout.",
        "description_bn": "প্রতিটি বাংলাদেশি আড্ডার জন্য সবচেয়ে মজার ও চেনা সব প্রশ্ন।",
        "cultural_mode": "family_friendly",
        "items": [
            # All 5 verbatim Bangla prompts guaranteed from the user's specification:
            ("most_likely_to", "Who is always the latest to arrive?", "কে সবচেয়ে বেশি দেরি করে?", "mild"),
            ("most_likely_to", "Who eats the most food at every hangout?", "কে সবচেয়ে বেশি খাবার খায়?", "mild"),
            ("most_likely_to", "Who is the biggest drama king or queen?", "কে সবচেয়ে বেশি নাটক করে?", "mild"),
            ("most_likely_to", "Who is the biggest family detective and gossip sleuth?", "কে পরিবারের সবচেয়ে বড় গোয়েন্দা?", "mild"),
            ("most_likely_to", "Who uses their mobile phone the most?", "কে সবচেয়ে বেশি মোবাইল ব্যবহার করে?", "mild"),
            ("most_likely_to", "Who says 'I'm on the way' while still in bed?", "বিছানায় শুয়ে থেকেই কে বলে 'এই তো রাস্তায় আছি'?", "mild"),
            ("most_likely_to", "Who secretly goes for a third plate of Kacchi Biryani?", "চুপচাপ তৃতীয় প্লেট কাচ্চি বিরিয়ানি কে নিতে যায়?", "mild"),
            ("most_likely_to", "Who becomes an instant cricket coach whenever Bangladesh plays?", "বাংলাদেশের খেলা চললেই কে নিজেই জাতীয় দলের কোচ হয়ে যায়?", "mild"),
            ("most_likely_to", "Who takes 47 selfies just to pick one profile picture?", "একটা প্রোফাইল পিকচারের জন্য ৪৭টা সেলফি কে তোলে?", "mild"),
            ("most_likely_to", "Who falls asleep first during a midnight cousin movie?", "রাত জাগা মুভি নাইটে কে সবার আগে ঘুমিয়ে পড়ে?", "mild"),
            ("most_likely_to", "Who negotiates rickshaw fare like a Supreme Court lawyer?", "রিকশা ভাড়া নিয়ে কে সুপ্রিম কোর্টের উকিলের মতো দরদাম করে?", "mild"),
            ("most_likely_to", "Who knows all the neighborhood and family tea before anyone else?", "পাড়ার আর পরিবারের সব খবর সবার আগে কার কাছে থাকে?", "fun"),
            ("most_likely_to", "Who will accidentally reply-all in the family WhatsApp group?", "ফ্যামিলি হোয়াটসঅ্যাপ গ্রুপে ভুল মেসেজ পাঠানোর সম্ভাবনা কার সবচেয়ে বেশি?", "fun"),
            ("most_likely_to", "Who plans a Cox's Bazar trip every month that never happens?", "প্রতি মাসে কে কক্সবাজার ট্রিপ প্ল্যান করে যা কখনোই হয় না?", "mild"),
            ("most_likely_to", "Who eats everyone else's fries or fuchka after saying 'I'm not hungry'?", "'আমার ক্ষুধা নেই' বলে শেষে সবার ফুচকা আর ফ্রাইজ কে খেয়ে ফেলে?", "mild"),
            ("most_likely_to", "Who forgets people's names two seconds after meeting them?", "পরিচয় হওয়ার দুই সেকেন্ড পরেই কে মানুষের নাম ভুলে যায়?", "mild"),
            ("most_likely_to", "Who is always looking for a phone charger?", "সবসময় কার ফোনে চার্জ থাকে না আর চার্জার খুঁজতে থাকে?", "mild"),
            ("most_likely_to", "Who would survive the longest without Wi-Fi during load-shedding?", "লোডশেডিং আর ওয়াই-ফাই ছাড়া কে সবচেয়ে বেশি সময় টিকে থাকতে পারবে?", "mild"),
        ],
    },
    {
        "slug": "mlt-eid-wedding-edition",
        "game_type": "most_likely_to",
        "title_en": "Eid & Wedding Most Likely To",
        "title_bn": "ঈদ ও বিয়েবাড়ি স্পেশাল",
        "description_en": "Salami hunters, dance-floor legends, and wedding food connoisseurs.",
        "description_bn": "সালামি শিকারি, হলুদের ড্যান্সার আর বিয়েবাড়ির মজার চরিত্র।",
        "cultural_mode": "eid_gathering",
        "items": [
            ("most_likely_to", "Who tracks down every single uncle and aunt for Eid Salami?", "ঈদের সালামির জন্য সব মামা-চাচা-খালাকে খুঁজে বের করবে কে?", "mild"),
            ("most_likely_to", "Who spends the most money on Eid outfits?", "ঈদের শপিংয়ে সবচেয়ে বেশি টাকা খরচ করে কে?", "mild"),
            ("most_likely_to", "Who gets married first out of this group?", "এই গ্রুপের মধ্যে কার বিয়েটা সবার আগে হবে?", "fun"),
            ("most_likely_to", "Who steals the spotlight on the Gaye Holud dance floor?", "গায়ে হলুদের নাচে স্টেজ কাঁপিয়ে দেবে কে?", "mild"),
            ("most_likely_to", "Who hides the groom's shoes and demands 50,000 taka?", "বরের জুতা লুকিয়ে ৫০ হাজার টাকা দাবি করবে কে?", "fun"),
            ("most_likely_to", "Who goes straight to the Borhani counter at every wedding?", "বিয়েবাড়িতে ঢুকেই কে সোজা বোরহানির টেবিলে চলে যায়?", "mild"),
            ("most_likely_to", "Who takes two hours just to drape a saree or iron a panjabi?", "শাড়ি পরতে বা পাঞ্জাবি ইস্ত্রি করতে দুই ঘণ্টা লাগায় কে?", "mild"),
            ("most_likely_to", "Who sleeps through Eid morning until lunchtime?", "ঈদের সকালে দুপুর পর্যন্ত ঘুমিয়ে থাকার সম্ভাবনা কার সবচেয়ে বেশি?", "mild"),
            ("most_likely_to", "Who becomes the unofficial wedding photographer with their phone?", "নিজের ফোন দিয়েই বিয়েবাড়ির আনঅফিশিয়াল ফটোগ্রাফার হয়ে যায় কে?", "mild"),
            ("most_likely_to", "Who dodges aunties' marriage questions like a ninja?", "আন্টিদের বিয়ের প্রশ্ন থেকে নিনজার মতো পালিয়ে বাঁচে কে?", "fun"),
            ("most_likely_to", "Who gets emotional and teary-eyed at every wedding bidaai?", "বিয়ের বিদায়ের সময় কে সবার আগে আবেগপ্রবণ হয়ে পড়ে?", "mild"),
            ("most_likely_to", "Who invites 20 extra friends to a cousin's wedding?", "কাজিনের বিয়েতে ২০ জন বাড়তি বন্ধুকে দাওয়াত দিয়ে ফেলবে কে?", "fun"),
        ],
    },
    {
        "slug": "mlt-cousins-campus-edition",
        "game_type": "most_likely_to",
        "title_en": "Cousins & Campus Chaos",
        "title_bn": "কাজিনস ও ভার্সিটি আড্ডা",
        "description_en": "Late-night thinkers, chaotic planners, and future millionaires.",
        "description_bn": "রাত জাগা প্ল্যানার, বন্ধুমহলের হিরো আর ভার্সিটি আড্ডার সব মজা।",
        "cultural_mode": "cousins_night",
        "items": [
            ("most_likely_to", "Who leaves messages on 'Seen' for three business days?", "মেসেজ 'Seen' করে তিন দিন পর রিপ্লাই দেয় কে?", "fun"),
            ("most_likely_to", "Who will accidentally become viral on Bangladeshi Facebook?", "বাংলাদেশি ফেসবুকে হুট করে ভাইরাল হয়ে যাওয়ার চান্স কার সবচেয়ে বেশি?", "fun"),
            ("most_likely_to", "Who starts a diet every Saturday and breaks it by Sunday evening?", "প্রতি শনিবার ডায়েট শুরু করে রোববার বিকেলেই ভেঙে ফেলে কে?", "mild"),
            ("most_likely_to", "Who is the first to say 'Let's order food!' at 1:30 AM?", "রাত দেড়টায় 'চল খাবার অর্ডার দেই!'—এই আইডিয়াটা কার মাথা থেকে আসে?", "mild"),
            ("most_likely_to", "Who becomes a millionaire first and forgets to treat everyone?", "সবার আগে কোটিপতি হয়ে ট্রিট দিতে ভুলে যাবে কে?", "fun"),
            ("most_likely_to", "Who cancels plans 10 minutes before leaving the house?", "বাসা থেকে বের হওয়ার ১০ মিনিট আগে প্ল্যান ক্যানসেল করে কে?", "fun"),
            ("most_likely_to", "Who gets caught laughing at the most serious moment?", "সবচেয়ে সিরিয়াস মুহূর্তে হাসি আটকে রাখতে না পেরে ধরা পড়ে কে?", "mild"),
            ("most_likely_to", "Who would accidentally spoil a movie ending for everyone?", "ভুল করে সবার আগে মুভির স্পয়লার দিয়ে দেয় কে?", "mild"),
            ("most_likely_to", "Who orders the most expensive item when someone else is paying?", "অন্য কেউ ট্রিট দিলে মেনুর সবচেয়ে দামি খাবারটা অর্ডার করে কে?", "fun"),
            ("most_likely_to", "Who starts studying only when the exam routine is already on the noticeboard?", "রুটিন দেওয়ার পর পড়াশোনা শুরু করে কে?", "mild"),
            ("most_likely_to", "Who ends up talking to random strangers like lifelong friends?", "অচেনা মানুষের সাথেও ৫ মিনিটে আজীবনের বন্ধুর মতো গল্প জুড়ে দেয় কে?", "mild"),
            ("most_likely_to", "Who will still be awake scrolling Reels at 4:00 AM?", "ভোর ৪টাতেও জেগে বসে রিলস স্ক্রল করতে থাকবে কে?", "mild"),
        ],
    },
]


async def seed_builtin_packs(session: AsyncSession) -> dict[str, int]:
    """Idempotently seed all built-in Bangladeshi bilingual content packs."""
    created_packs = 0
    created_items = 0

    for pack_data in WORD_PAIR_PACKS:
        existing = await session.scalar(
            select(ContentPack).where(ContentPack.slug == pack_data["slug"])
        )
        if existing is not None:
            continue

        pack = ContentPack(
            slug=pack_data["slug"],
            game_type=pack_data["game_type"],
            title_en=pack_data["title_en"],
            title_bn=pack_data["title_bn"],
            description_en=pack_data["description_en"],
            description_bn=pack_data["description_bn"],
            cultural_mode=pack_data["cultural_mode"],
            is_builtin=True,
            owner_token_hash=None,
        )
        session.add(pack)
        await session.flush()
        created_packs += 1

        for (
            cat_en,
            cat_bn,
            common_en,
            common_bn,
            aliases,
            spy_en,
            spy_bn,
            difficulty,
        ) in pack_data["pairs"]:
            session.add(
                WordPair(
                    pack_id=pack.id,
                    category_en=cat_en,
                    category_bn=cat_bn,
                    common_word_en=common_en,
                    common_word_bn=common_bn,
                    common_aliases=aliases,
                    spy_word_en=spy_en,
                    spy_word_bn=spy_bn,
                    difficulty=difficulty,
                )
            )
            created_items += 1

    for pack_data in PROMPT_PACKS:
        existing = await session.scalar(
            select(ContentPack).where(ContentPack.slug == pack_data["slug"])
        )
        if existing is not None:
            continue

        pack = ContentPack(
            slug=pack_data["slug"],
            game_type=pack_data["game_type"],
            title_en=pack_data["title_en"],
            title_bn=pack_data["title_bn"],
            description_en=pack_data["description_en"],
            description_bn=pack_data["description_bn"],
            cultural_mode=pack_data["cultural_mode"],
            is_builtin=True,
            owner_token_hash=None,
        )
        session.add(pack)
        await session.flush()
        created_packs += 1

        for prompt_type, text_en, text_bn, intensity in pack_data["items"]:
            session.add(
                PromptItem(
                    pack_id=pack.id,
                    prompt_type=prompt_type,
                    text_en=text_en,
                    text_bn=text_bn,
                    intensity=intensity,
                    cultural_mode=pack_data["cultural_mode"],
                )
            )
            created_items += 1

    await session.commit()
    return {"packs_created": created_packs, "items_created": created_items}
