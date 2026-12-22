/*
 * Northern Rockies Chito-Ryu — grading syllabus (read-only reference data).
 *
 * Ported once from the club's examination requirements. To update the
 * syllabus, edit the arrays below by hand. Each rank lists the requirements
 * to EARN that rank (i.e. graded from the rank below it).
 *
 * Requirement `cat` values map to the display headings in CATEGORY_LABELS.
 * Categories render in the order given by CATEGORY_ORDER.
 */

const CATEGORY_ORDER = ['kihon', 'kata', 'bunkai', 'kumite', 'theory', 'terminology', 'self_defense'];

const CATEGORY_LABELS = {
    kihon: 'Kihon',
    kata: 'Kata',
    bunkai: 'Bunkai',
    kumite: 'Kumite',
    theory: 'Theory',
    terminology: 'Terminology',
    self_defense: 'Self Defense'
};

const CURRICULUM = [
    { name: '9th Kyu', color: 'White', category: 'kyu', requirements: [] },

    {
        name: '8th Kyu', color: 'White / Black Stripe', category: 'kyu', requirements: [
            { cat: 'kihon', text: 'Kihon Dosa Ichi (Basic Movements 1)' },
            { cat: 'kihon', text: 'Kihon Dosa Ni (Basic Movements 2)' },
            { cat: 'kihon', text: 'Sei Ken No Migi / Hidari (punches to the right and left)' },
            { cat: 'kihon', text: 'Zenshin Kotai (to move forward and backward)' },
            { cat: 'kata', text: 'Empi No Kata (Elbow Strike Form)' },
            { cat: 'kihon', text: '4 Geri: Mae, Yoko, Mawashi (full pivot kicking top of instep) and Ushiro' },
            { cat: 'kumite', text: 'Kumite Techniques: Kizami Zuki, Gyaku Zuki, Kizami / Gyaku Combination' },
            { cat: 'theory', text: 'Ability to tie belt' },
            { cat: 'theory', text: 'Verbal Questions — Etiquette: bowing, shoes, postures, washing/cleaning the floor, group tasks, keeping position; Showa (in English)' },
            { cat: 'terminology', text: 'Verbal Questions — Terminology: Sensei, Senpai, Dojo, Karate, Kata, Kihon, Kumite, Kiyotsuke, Rei, Yame, 1–10 (Japanese), Jodan, Chudan, Gedan, Hajime' }
        ]
    },

    {
        name: '7th Kyu', color: 'Yellow', category: 'kyu', requirements: [
            { cat: 'kata', text: 'Kihon Kata Ichi (Basic Kata 1)' },
            { cat: 'kata', text: 'Shi Ho Wari' },
            { cat: 'kata', text: 'Shime No Kata' },
            { cat: 'kihon', text: 'Ni Ju Shichi Te Waza (27 Hand Techniques)' },
            { cat: 'kihon', text: 'Ukemi: Niso, Ushiro, and Zenpo Kaiten' },
            { cat: 'self_defense', text: 'Te Hodoki 1–3' },
            { cat: 'kumite', text: 'Kumite Techniques: Chase Punch (or chase motion, move hand and punch); Mawashi Gari (from front and back leg); Ura Mawashi Gari (from front and back leg); Throw from Chase Punch' },
            { cat: 'kihon', text: 'Review: Zenshin Kote; 4 Geri (Mae Kakomi and Kaage, Yoko Kakomi going forward, Mawashi traditional kicking with ball of foot, and Mawari Ushiro)' },
            { cat: 'theory', text: 'Verbal Questions — Etiquette: verbal sayings when we bow, explain "Hai", late arrival, adjusting gi, coming to front of class, when to kiai, hygiene, when to use the term Sensei; Showa (in Japanese)' },
            { cat: 'terminology', text: 'Verbal Questions — Terminology: all previous + Seisan Dachi, Shiko Dachi, Kosa Dachi, Uchi Hachiji Dachi, Migi, Hizan, Mae, Ushiro, Zuki, Uke, Uchi, Keri, Dachi, Kakomi and Kaage' }
        ]
    },

    {
        name: '6th Kyu', color: 'Orange', category: 'kyu', requirements: [
            { cat: 'kihon', text: 'Kihon Dosa San (Basic Movements 3)' },
            { cat: 'kata', text: 'Kihon Kata Ni (Basic Kata 2)' },
            { cat: 'kata', text: 'Shi Ho Hai (to pay tribute to the four directions)' },
            { cat: 'kata', text: 'Ni Sei Shi Dai (24 greater)' },
            { cat: 'bunkai', text: 'Ni Sei Shi Bunkai 1–6' },
            { cat: 'kihon', text: 'Ukemi: Zenpo Kaiten with straight leg, Mae Ukemi' },
            { cat: 'kata', text: 'Tai Sabaki as a kata' },
            { cat: 'kihon', text: 'Bo Kihon Ichi' },
            { cat: 'kumite', text: 'Jiyu Kumite: Sen, Go No Sen, and Sen No Sen' },
            { cat: 'kata', text: 'Review: Shi Ho Wari with Shift; Ukemi from previous grading; Showa (Japanese)' },
            { cat: 'theory', text: 'Verbal Questions — Etiquette: eating meals with the dojo, Sensei vs. Senpai lessons' },
            { cat: 'terminology', text: 'Verbal Questions — Terminology: all previous + Budo, Do, Chito-ryu, Gyaku Zuki, Kizami Zuki, Mae Te Zuki, Choku Zuki, Empi Uchi, Kosa Dachi, Bunkai, Ukemi, Shime, Shomen, Seiza' }
        ]
    },

    {
        name: '5th Kyu', color: 'Green', category: 'kyu', requirements: [
            { cat: 'kihon', text: 'Kihon Dosa Yon (Basic Form 4)' },
            { cat: 'kata', text: 'Kihon Kata San (Basic Kata 3)' },
            { cat: 'bunkai', text: 'Taisabaki with a Partner as a Bunkai' },
            { cat: 'kata', text: 'Rohai Sho' },
            { cat: 'bunkai', text: 'Ni Sei Shi Bunkai 7–11' },
            { cat: 'kihon', text: 'Ukemi: all previous + Koho Kaiten, Zenpo Kaiten under a Belt' },
            { cat: 'kata', text: 'Shi Ho Hai Kata with Bo' },
            { cat: 'kumite', text: 'Jiyu Kumite: Uraken; Front and Rear Leg Sweeps; Use forward/backwards footwork to set up an attack' },
            { cat: 'kata', text: 'Review: Ni Sei Shi Dai, Kihon Kata Ni, Bo Kihon Ichi, Kihon Dosa San' },
            { cat: 'theory', text: 'Verbal Questions — Etiquette: Say Showa and Commands to Open & Close Class' },
            { cat: 'terminology', text: 'Verbal Questions — Terminology: all previous + Tetsui Uchi, Osae Oke, Sayu Zuki, Hiza Tate Ashi Dachi, Kiku Buri, Zanshin, Kime, Tei Sho Uchi, Neko Ashi Dachi, Uraken Uchi/Uke (Soto and Uchi)' }
        ]
    },

    {
        name: '4th Kyu', color: 'Green / Black Stripe', category: 'kyu', requirements: [
            { cat: 'kata', text: 'Seisan' },
            { cat: 'kata', text: 'Sequence of Bassai' },
            { cat: 'bunkai', text: 'Ni Sei Shi Bunkai 1–11' },
            { cat: 'self_defense', text: 'Te Hodo-oki 1–7' },
            { cat: 'kihon', text: 'Bi Kihon Ni' },
            { cat: 'kihon', text: 'Ukemi: all previous + Kaiten Guruma, Mae Ukemi Ni' },
            { cat: 'kumite', text: 'Jiyu Kumite: Hard and Soft Checking; Use of Different Distances (long, medium, short) for attack and defense' },
            { cat: 'bunkai', text: 'Kata Bunkai: 2 motions from Seisan and Rohai Sho (1 basic and 1 more advanced for each kata)' },
            { cat: 'kata', text: 'Review: Kihon Kata San, Rohai Sho' },
            { cat: 'terminology', text: 'Verbal Questions — Terminology: all previous + Rinten, Hanten, Kaeshi, Mawari Migi, Gi O Naoshite, Kuzushi, Nage, Onayo Gozaimasu, Itadakimasu, Sumimasen' }
        ]
    },

    {
        name: '3rd Kyu', color: 'Blue', category: 'kyu', requirements: [
            { cat: 'kata', text: 'Bassai' },
            { cat: 'kata', text: 'Rohai Dai' },
            { cat: 'bunkai', text: 'Ni Sei Shi Bunkai Left Side' },
            { cat: 'kata', text: 'Juni Ho' },
            { cat: 'kumite', text: 'Jiyu Kumite: Attack Offline; Cornering Opponent; Escape being Cornered; Avoiding/Blocking' },
            { cat: 'bunkai', text: 'Kata Bunkai: 2 motions from Bassai and new part of Rohai Dai (1 basic and 1 more advanced for each kata)' },
            { cat: 'kata', text: 'Review: Bo Kihon Ni, Kihon Kata San, Seisan' },
            { cat: 'terminology', text: 'Verbal Questions — Terminology: review of all previous' }
        ]
    },

    {
        name: '2nd Kyu', color: 'Brown', category: 'kyu', requirements: [
            { cat: 'kata', text: 'Sakagawa No Kon' },
            { cat: 'kata', text: 'Shushi No Sho' },
            { cat: 'kata', text: 'Hen Shu Ho 1–5' },
            { cat: 'kihon', text: 'Kihon Dosa San Speed Kata' },
            { cat: 'kihon', text: 'Kihon Dosa Yon Speed Kata' },
            { cat: 'kihon', text: 'Ukemi: all previous + Zenpo slow dive, Zenpo through two belts, Zenpo on floor' },
            { cat: 'kata', text: 'Sequence of Sanshiryu' },
            { cat: 'kata', text: 'Sequence of Annan' },
            { cat: 'kumite', text: 'Jiyu Kumite: Attacking opponent who is cutting; Attack, Retract, immediately attack' },
            { cat: 'bunkai', text: 'Kata Bunkai: 2 motions from Bassai (1 basic and 1 more advanced)' },
            { cat: 'theory', text: 'Teach Beginner Level Class' },
            { cat: 'kata', text: 'Review: 1 from hat, Rohai Dai, Bassai' },
            { cat: 'theory', text: "In Class Written Exam: Criteria to score a point in Kumite; History of Karate and Chito-Ryu; Terminology (all bold in Harpe Sensei's booklet, not including officiating or expressions)" }
        ]
    },

    {
        name: '1st Kyu', color: 'Brown / Black Stripe', category: 'kyu', requirements: [
            { cat: 'kata', text: 'Sanshiryu' },
            { cat: 'kata', text: 'Chinto' },
            { cat: 'kata', text: 'Sakagawa No Kon' },
            { cat: 'kata', text: 'Hen Shu Ho 1–10' },
            { cat: 'kata', text: 'Kumi Bo' },
            { cat: 'kumite', text: 'Jiyu Kumite: From chest to chest either score on break or throw; Adjusting distance with feel change or cutting; Fake Kicks' },
            { cat: 'bunkai', text: 'Kata Bunkai: 2 motions from Chinto and Sanshiryu (1 basic and 1 more advanced for each kata)' },
            { cat: 'theory', text: 'Teach Intermediate Level Class' },
            { cat: 'kata', text: 'Review: 2 from hat, Annan, Bassai' },
            { cat: 'theory', text: "In Class Written Exam: Criteria for Judging Kata; History of Karate and Chito-Ryu; Terminology (all bold in Harpe Sensei's booklet, including officiating, expressions, greetings)" }
        ]
    },

    {
        name: 'Shodan', color: 'Black', category: 'dan', requirements: [
            { cat: 'theory', text: "Any or all of previous kata as per Soke or Taneda Sensei's Request" },
            { cat: 'kata', text: "Bassai" },
            { cat: 'kata', text: "Chinto" },
            { cat: 'kata', text: "Sochin" }
        ]
    },

    { name: 'Nidan', color: 'Black', category: 'dan', requirements: [] },
    { name: 'Sandan', color: 'Black', category: 'dan', requirements: [] },
    { name: 'Yondan', color: 'Black', category: 'dan', requirements: [] },
    { name: 'Godan', color: 'Black', category: 'dan', requirements: [] }
];
