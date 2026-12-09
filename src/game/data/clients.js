// Client tiers and the roster (12 clients, 3 per tier). Looks are in src/characters/roster.js (same ids).
// Each client: name, role, tier, personality, look (one line), lines { greet, wait, handover, delighted[3],
// impressed[3], disappointed[3] } and 2-3 orders:
//   { weapon, element (or null), base (gold before grade/tier), budget (material deposit), steel (recommended),
//     story (what they say when asking), wish: { text, stat?, min?, noFlaws?: [kinds], element?: true,
//     maxWeight? (g, hilt step), minOverall? } }
// Wish checks live in scoring.js (wishMet). orders[0] of Ylva is the first order of a new game.
// Kept for older code: client.order (= orders[0]), client.story, client.reactions { great, good, meh, bad }.
export const TIERS = {
  villager: { id: 'villager', label: 'Villager', mult: 1.0, repMin: 0, patience: 1.0 },
  adventurer: { id: 'adventurer', label: 'Adventurer', mult: 1.5, repMin: 16, patience: 0.9 },
  knight: { id: 'knight', label: 'Knight', mult: 2.1, repMin: 55, patience: 0.8 },
  noble: { id: 'noble', label: 'Noble', mult: 2.8, repMin: 130, patience: 0.7 },
};

const ALL_FLAWS = ['crack', 'warp', 'burn', 'gouge', 'grain', 'soft', 'brittle'];

export const CLIENTS = {
  // ---------------- villagers ----------------
  ylva: {
    name: 'Ylva Hart', role: 'Trapper', tier: 'villager', personality: 'weary',
    look: 'Snow on her brown wool hood, a fur collar, a trapper\'s satchel and pouches.',
    orders: [
      { weapon: 'dagger', element: 'frost', base: 40, budget: 50, steel: 'fine',
        story: 'My father\'s knife snapped on the river ice last week. I walk the snare line before dawn, and I need a blade that will not fail me out there.',
        wish: { text: 'Must not snap in the cold', stat: 'toughness', min: 0.6, noFlaws: ['crack'] } },
      { weapon: 'spear', element: 'frost', base: 60, budget: 60, steel: 'fine',
        story: 'There is a wolf that follows my line now. Big, grey, patient. I would like to be more patient than him.',
        wish: { text: 'Steady at arm\'s length', stat: 'balance', min: 0.6 } },
    ],
    lines: {
      greet: ['Evening, smith. Cold enough to crack teeth out there.', 'You keep a warm forge. I could stand here all night.'],
      wait: ['Take your time. The snares can wait. Probably.', 'Is that my steel glowing? It looks angry.'],
      handover: ['Is it done? Let me feel the weight of it.', 'Careful, I have waited all night for this.'],
      delighted: ['It sings in the cold! Father would have wept. Thank you, smith.', 'Oh, that is a blade with a heartbeat. The wolves had better behave.', 'I will name it after you. Something short. Something sharp.'],
      impressed: ['Light, sharp and true. This will see me through the winter.', 'Good work. Honest work. I can trust this one.', 'That will do nicely. Better than nicely.'],
      disappointed: ['It cuts... I suppose it will do for skinning.', 'That is not what I asked for. Still, a knife is a knife.', 'Hm. I will keep my old whetstone close.'],
    },
  },
  bram: {
    name: 'Bram Tolley', role: 'Miller', tier: 'villager', personality: 'cheerful',
    look: 'A big floury miller in a brown knitted wool cap pulled down over his ears, a sage wool shirt, linen apron and a red scarf.',
    orders: [
      { weapon: 'axe', element: null, base: 70, budget: 45, steel: 'common',
        story: 'The ice has frozen my millwheel solid, and the wife says if I hit it with the bread knife one more time she will hit me with the wheel.',
        wish: { text: 'Strong enough to chop ice all day', stat: 'toughness', min: 0.55 } },
      { weapon: 'dagger', element: 'fire', base: 40, budget: 45, steel: 'common',
        story: 'A knife for the bakery! Warm, if you can manage it. Cold butter is the enemy of all that is good.',
        wish: { text: 'Keen enough to slice warm bread', stat: 'sharpness', min: 0.6 } },
    ],
    lines: {
      greet: ['Ho there! Smells like hot iron and good decisions in here.', 'Evening! I brought you a heel of rye. It is mostly for me.'],
      wait: ['No rush! I am enjoying the fire. And the rye.', 'Mind if I warm my hands? Lovely, lovely.'],
      handover: ['Ooh, let us have a look at her!', 'Is that mine? Look at the shine on it!'],
      delighted: ['Ha! Look at it go! The wheel does not stand a chance!', 'I could kiss you, smith. I will not. But I could.', 'Wait until the wife sees this. She will want one too.'],
      impressed: ['Now that is a proper tool. Solid as a millstone.', 'Good and heavy, good and honest. Thank you kindly.', 'That will last longer than my knees, I reckon.'],
      disappointed: ['Ah. Well. It is... a shape. I can work with a shape.', 'Bit wobbly, eh? Like my cart. We will get on fine.', 'Oh dear. Do not tell the wife I paid for this.'],
    },
  },
  marta: {
    name: 'Old Marta Fenn', role: 'Herb-wife', tier: 'villager', personality: 'gruff',
    look: 'A small grey-haired herb-wife with a rust-brown wool hood up over her head, a heather robe, rust shawl, apron and a crooked staff.',
    orders: [
      { weapon: 'dagger', element: 'lightning', base: 40, budget: 50, steel: 'fine',
        story: 'I need a root knife. The frost roots only show themselves in a storm, and they bite. Do not laugh.',
        wish: { text: 'No cracks, no warps, nothing silly', noFlaws: ['crack', 'warp'] } },
      { weapon: 'spear', element: null, base: 60, budget: 50, steel: 'common',
        story: 'A walking spear. For walking. And for the goat that thinks it owns my path.',
        wish: { text: 'Light enough for old arms', maxWeight: 420 } },
    ],
    lines: {
      greet: ['Close that door, you were born in a forge, not a barn.', 'Hmph. You are younger than the last smith. Try to be better.'],
      wait: ['I am not getting any younger. Neither are you.', 'Tap, tap, tap. Is that work or music?'],
      handover: ['Give it here. Let us see if you listened.', 'Well? Do not just hold it like a baby.'],
      delighted: ['...Fine. It is fine. It is very fine. Do not let it go to your head.', 'Hah! The goat will write letters home about this.', 'Your grandmother would be proud. I knew your grandmother. Barely.'],
      impressed: ['Hm. Good. You did listen after all.', 'Solid. Like porridge. That is a compliment.', 'Better than I expected, which was not much. Well done.'],
      disappointed: ['I have seen better edges on a turnip.', 'Hmph. I will use it to stir the pot.', 'You will do better next time. You had better.'],
    },
  },
  // ---------------- adventurers ----------------
  kestrel: {
    name: 'Kestrel Vane', role: 'Bounty Tracker', tier: 'adventurer', personality: 'haughty',
    look: 'A lean tracker in dark green leather and a moss cloak, a quiver of grey-fletched arrows on her back.',
    orders: [
      { weapon: 'longsword', element: 'lightning', base: 120, budget: 90, steel: 'fine',
        story: 'I hunt a man who hides in thunderstorms. Clever. I would like a sword that is cleverer.',
        wish: { text: 'Quick as a falcon', stat: 'balance', min: 0.65 } },
      { weapon: 'dagger', element: 'frost', base: 40, budget: 80, steel: 'master',
        story: 'A throwing knife that comes back cold. Do not ask why it needs to come back cold.',
        wish: { text: 'Keen enough to split a hair', stat: 'sharpness', min: 0.72 } },
      { weapon: 'spear', element: 'fire', base: 60, budget: 80, steel: 'fine',
        story: 'There are trolls in the high pass, and trolls hate fire. I hate trolls. Everyone wins.',
        wish: { text: 'The fire must truly burn', element: true, stat: 'element', min: 0.6 } },
    ],
    lines: {
      greet: ['You are the smith they mention in the taverns? Smaller than the stories.', 'I was told you were the best this side of the river. Prove it.'],
      wait: ['I do not wait for many people. Feel honoured.', 'The bounty does not sleep, smith. Neither, apparently, do you.'],
      handover: ['Let us see whether the taverns lied.', 'Hand it over. Slowly. I like to look at things properly.'],
      delighted: ['...Oh. Oh, that is beautiful. Do not tell anyone I said that.', 'The taverns undersold you. I will correct them. Loudly.', 'With this, the man in the storm is already caught. He just does not know it.'],
      impressed: ['Acceptable. More than acceptable, if I am honest.', 'Good balance. You have a feel for it.', 'I have paid more for worse. Many times.'],
      disappointed: ['I expected more. I usually do.', 'This will do until I find a real smith.', 'Hm. Even the storm man would laugh at this.'],
    },
  },
  dorn: {
    name: 'Dorn Ashby', role: 'Sellsword', tier: 'adventurer', personality: 'gruff',
    look: 'A huge bearded sellsword in an oxblood tunic and fur hat, a round shield and a bedroll on his back.',
    orders: [
      { weapon: 'axe', element: 'fire', base: 70, budget: 90, steel: 'fine',
        story: 'Caravan job to the salt mines. Bandits on the road, ice on the bandits. Need something that bites through both.',
        wish: { text: 'Must not shatter in the cold', stat: 'toughness', min: 0.65, noFlaws: ['crack', 'brittle'] } },
      { weapon: 'longsword', element: 'frost', base: 120, budget: 90, steel: 'fine',
        story: 'Old sword broke on a shield. Shield was fine. That was the problem.',
        wish: { text: 'No cracks, no warps', noFlaws: ['crack', 'warp'] } },
    ],
    lines: {
      greet: ['Smith.', 'Need a blade. Heard you make them.'],
      wait: ['...', 'Fire is nice. Keep going.'],
      handover: ['Show me.', 'Right. Give it.'],
      delighted: ['Ha! HA! Now that is an axe!', 'Bandits will cry. I will laugh. Good trade.', '...I like you, smith. Do not make it weird.'],
      impressed: ['Good steel.', 'It will do the job. Thanks.', 'Heavy where it counts. Good.'],
      disappointed: ['Hrm.', 'Seen worse. Not often.', 'It will break. Then I will be back. Angry.'],
    },
  },
  pip: {
    name: 'Pip Marrow', role: 'Treasure Hunter', tier: 'adventurer', personality: 'eager',
    look: 'A freckled ginger youth in a dented kettle helm, a mustard jerkin with one red sleeve, satchel and an overstuffed pack.',
    orders: [
      { weapon: 'longsword', element: 'fire', base: 120, budget: 80, steel: 'fine',
        story: 'I found a map! A real one, with an X and everything! There might be a dragon. There is definitely a cave. I need a sword for the cave.',
        wish: { text: 'Light enough for a young squire', maxWeight: 1050 } },
      { weapon: 'dagger', element: 'lightning', base: 40, budget: 70, steel: 'fine',
        story: 'A dagger that crackles! For dramatic entrances. Also for opening crates.',
        wish: { text: 'The lightning must really crackle', element: true, stat: 'element', min: 0.55 } },
    ],
    lines: {
      greet: ['Hello! Hi! Are you the smith? You look like a smith! This is so exciting!', 'Is that a real anvil? Can I touch it? I will not touch it.'],
      wait: ['Is it done? Is it done now? How about now?', 'I am going to be SO brave with this.'],
      handover: ['Oh oh oh, is that it? Can I hold it? I am holding it!', 'Mine? Mine! Look at it!'],
      delighted: ['IT IS PERFECT. I am going to cry. I am crying. Is that allowed?', 'The dragon is going to be SO surprised!', 'Best. Day. Ever. Sorry, map. Second best thing I own now.'],
      impressed: ['Whoa. It feels like a real hero sword!', 'This is really good! I mean, I do not know swords. But it feels good!', 'Thank you! I will tell everyone in the cave about you.'],
      disappointed: ['Oh. That is... fine! It is fine. Swords are pointy, that is the main thing.', 'Hm, it is a bit wobbly. Maybe the dragon will not notice.', 'I will still be brave. Just... more carefully.'],
    },
  },
  // ---------------- knights ----------------
  aldric: {
    name: 'Ser Aldric Penhallow', role: 'Knight of the Tower', tier: 'knight', personality: 'weary',
    look: 'A white-haired knight in steel plate and a crimson tabard with a gold tower, his helm tucked under his arm.',
    orders: [
      { weapon: 'longsword', element: 'frost', base: 130, budget: 160, steel: 'master',
        story: 'A frost longsword. I ride north at dawn, and I would rather not ride with my grandfather\'s blade again. It has seen enough winters.',
        wish: { text: 'Must not shatter in the cold', stat: 'toughness', min: 0.7, noFlaws: ['crack', 'brittle'] } },
      { weapon: 'spear', element: 'lightning', base: 70, budget: 150, steel: 'fine',
        story: 'A boar spear for the hunt the Duke insists on every winter. I would like to win it once before I die. Preferably soon.',
        wish: { text: 'Balanced like a lance', stat: 'balance', min: 0.7 } },
    ],
    lines: {
      greet: ['Good evening, smith. Forgive the snow. It follows me these days.', 'Ah. Warmth. I had forgotten what it felt like.'],
      wait: ['Take your time. Good steel is never in a hurry.', 'I used to watch the old smith work. You have a better rhythm.'],
      handover: ['Let me see her, then.', 'My hands are cold, but they still know a good blade.'],
      delighted: ['Forty years I have carried swords. This is the first one that carries me.', 'Grandfather, forgive me. This is the better blade.', 'I may live to see spring after all.'],
      impressed: ['A fine blade. Truly. You honour the trade.', 'Steady and true. It will serve.', 'Good. Very good. The north will not frighten it.'],
      disappointed: ['Hm. It will hold a line. Perhaps not for long.', 'I have carried worse. I had hoped for better.', 'Well. Grandfather\'s blade may ride with me after all.'],
    },
  },
  corva: {
    name: 'Dame Corva Tallis', role: 'Knight of the Star', tier: 'knight', personality: 'shy',
    look: 'A tall quiet knight in a closed great helm, dark steel and a navy tabard with a white star, snow on her shoulders.',
    orders: [
      { weapon: 'longsword', element: 'lightning', base: 130, budget: 160, steel: 'master',
        story: 'I... would like a sword. For the tourney. Everyone will be watching, so it should be... good. Please.',
        wish: { text: 'Not a single flaw', noFlaws: ALL_FLAWS } },
      { weapon: 'axe', element: 'frost', base: 80, budget: 150, steel: 'fine',
        story: 'An axe. For the gate of the Star Hall. It is stuck. It has been stuck for a year. Nobody else will say so.',
        wish: { text: 'Strong enough to open a stubborn gate', stat: 'toughness', min: 0.7 } },
    ],
    lines: {
      greet: ['Oh. Hello. Sorry. Is this... the forge?', '...Good evening. I will just... stand here.'],
      wait: ['Sorry. Am I in the way?', '...It is very warm in here. That is nice.'],
      handover: ['Is that... for me? Thank you.', 'May I...? Thank you.'],
      delighted: ['Oh! Oh, it is wonderful. Sorry, I am... very happy.', 'Everyone will be watching. Good. Let them.', 'I... I think I will win. I have never said that before.'],
      impressed: ['It is very good. Thank you. Really.', 'Oh, it feels right. Like it knows me.', 'I will take good care of it. I promise.'],
      disappointed: ['Oh. It is... nice. Thank you.', 'I am sure it is fine. I am sure I am the problem.', '...I will practise more. With this. Somehow.'],
    },
  },
  hamish: {
    name: 'Ser Hamish Oakes', role: 'Knight Errant', tier: 'knight', personality: 'cheerful',
    look: 'A rosy young knight in bright plate, a kettle helm, a fur collar and a green tabard with a gold chevron.',
    orders: [
      { weapon: 'longsword', element: 'fire', base: 130, budget: 150, steel: 'fine',
        story: 'It is for my squire! Tam turns fourteen tomorrow. He keeps borrowing mine and falling over, so something lighter, if you please.',
        wish: { text: 'Light enough for a young squire', maxWeight: 1000 } },
      { weapon: 'spear', element: 'fire', base: 70, budget: 140, steel: 'fine',
        story: 'A spear for the winter feast joust! They say I cannot win. They are probably right. But let us make them nervous.',
        wish: { text: 'Fine work, nothing less', minOverall: 0.6 } },
    ],
    lines: {
      greet: ['Good smith! What a night! What a forge! What a smell!', 'Evening! Do you take knights? I am a knight. Mostly.'],
      wait: ['Marvellous. Marvellous. Carry on!', 'I could watch you all night. I might!'],
      handover: ['Is it ready? Splendid! Let me at it!', 'Ooh, show me, show me!'],
      delighted: ['Splendid! Glorious! Tam will faint! In a good way!', 'Ha! Feel that swing! I am buying everyone a drink!', 'You, my friend, are a wizard of the hammer.'],
      impressed: ['Very good! Very, very good!', 'A proper knight\'s blade. Thank you, friend.', 'That will do us proud.'],
      disappointed: ['Ah! Well! Character, that is what it has. Character!', 'It is fine! Tam falls over anyway.', 'Hm, a bit sorry-looking. Like me after the feast.'],
    },
  },
  // ---------------- nobles ----------------
  seraphine: {
    name: 'Lady Seraphine Vey', role: 'Countess of Veymarch', tier: 'noble', personality: 'haughty',
    look: 'A pale dark-haired countess in wine-red velvet with gold trim, an ermine collar, a jewelled circlet and necklace.',
    orders: [
      { weapon: 'dagger', element: 'frost', base: 50, budget: 260, steel: 'master',
        story: 'A dagger for my brother\'s wedding. A gift. It should say: I love you, and also, I am watching you.',
        wish: { text: 'Not a single flaw', noFlaws: ALL_FLAWS } },
      { weapon: 'longsword', element: 'lightning', base: 140, budget: 280, steel: 'master',
        story: 'My champion lost his sword in the lake. Do not ask. A replacement, worthy of my house, by the end of the week.',
        wish: { text: 'Fine work, nothing less', minOverall: 0.65 } },
    ],
    lines: {
      greet: ['So this is the famous forge. It is... smaller in person.', 'Do not bow, the soot will get on my gown.'],
      wait: ['I trust you are not keeping me waiting on purpose.', 'Charming. The smoke has a certain... rustic note.'],
      handover: ['Well? Present it properly.', 'Let me see what my gold has bought.'],
      delighted: ['Oh. Oh my. My brother will be furious with envy. Perfect.', 'This is worthy of my house. I do not say that lightly. Or often.', 'You will have my patronage, smith. Try to deserve it.'],
      impressed: ['Adequate. No, better than adequate.', 'Hm. I see why they speak of you.', 'It will do very nicely in the hall.'],
      disappointed: ['How quaint. I shall hang it somewhere dark.', 'I expected a blade, not an apology.', 'My champion has had worse luck. Recently. In a lake.'],
    },
  },
  osric: {
    name: 'Lord Osric Thorne', role: 'Margrave of the North March', tier: 'noble', personality: 'gruff',
    look: 'A broad lord in blackened plate, a deep green cloak, a sable collar, a sable-banded deep green hat with a gold crown over it, and a ruby pendant.',
    orders: [
      { weapon: 'axe', element: 'fire', base: 90, budget: 280, steel: 'master',
        story: 'The March needs a symbol. Something to raise when the beacons are lit. An axe. A burning one.',
        wish: { text: 'The fire must truly burn', element: true, stat: 'element', min: 0.65 } },
      { weapon: 'longsword', element: 'frost', base: 140, budget: 300, steel: 'master',
        story: 'My father\'s sword is a relic. I need one that still works. Frost, like the March.',
        wish: { text: 'Must not shatter in the cold', stat: 'toughness', min: 0.72, noFlaws: ['crack', 'brittle'] } },
      { weapon: 'spear', element: 'lightning', base: 80, budget: 260, steel: 'master',
        story: 'A banner spear. Tall, proud, and it should be able to put a hole in a man who disagrees.',
        wish: { text: 'Balanced like a lance', stat: 'balance', min: 0.7 } },
    ],
    lines: {
      greet: ['Smith. The March has need of you.', 'You are the one. Good. I hate waiting.'],
      wait: ['I said I hate waiting.', 'The beacons will not light themselves.'],
      handover: ['Give it here.', 'Let me feel it.'],
      delighted: ['THIS. This is what the March needs.', 'By the old kings. You have outdone yourself.', 'Name your price. Then double it. I mean it.'],
      impressed: ['Strong. Good. The March thanks you.', 'Fine work. You have my respect.', 'This will be raised high.'],
      disappointed: ['The March deserves better.', 'I will not raise this. I will hide it.', 'Do it again. Better. Next time.'],
    },
  },
  elsbeth: {
    name: 'Countess Elsbeth Drey', role: 'Heir of Drey', tier: 'noble', personality: 'shy',
    look: 'A young golden-haired heiress in deep blue and violet, a mantle with a pale fur trim, a slim circlet and an amethyst necklace.',
    orders: [
      { weapon: 'dagger', element: 'lightning', base: 50, budget: 240, steel: 'master',
        story: 'My mother says an heir must carry steel. I... would rather it be pretty steel. Is that allowed?',
        wish: { text: 'Light enough for a young hand', maxWeight: 260 } },
      { weapon: 'spear', element: 'frost', base: 80, budget: 260, steel: 'master',
        story: 'For my guard captain. She saved my life in the pass. I could not think of anything good enough, so... a spear?',
        wish: { text: 'Fine work, nothing less', minOverall: 0.65 } },
    ],
    lines: {
      greet: ['Hello. I hope I am not disturbing. Mother said I should come myself.', 'Oh, it is so warm in here. Hello, smith.'],
      wait: ['Is that how it is done? It is beautiful to watch.', 'I will not touch anything. I promise.'],
      handover: ['Is it ready? May I see?', 'Oh... is that it?'],
      delighted: ['It is so beautiful. I do not want to hit anything with it.', 'Mother will finally say something nice. Maybe.', 'Thank you. Truly. I will remember this.'],
      impressed: ['It is lovely. Really. Thank you.', 'Oh, it is lighter than I thought. And so bright.', 'I think I like carrying steel now.'],
      disappointed: ['Oh. That is... all right. It is all right.', 'Maybe I will not show Mother. Not yet.', 'It is fine. I am sure it is fine.'],
    },
  },
};

// painted portraits present in public/portraits/<id>.jpg (made from the 3D characters, see CREDITS.md)
const PORTRAITS = ['ylva', 'bram', 'marta', 'kestrel', 'dorn', 'pip', 'aldric', 'corva', 'hamish', 'seraphine', 'osric', 'elsbeth'];
// derived fields + compat for older code (shots, test step)
for (const [id, c] of Object.entries(CLIENTS)) {
  c.id = id;
  c.portrait = PORTRAITS.includes(id) ? `${import.meta.env?.BASE_URL ?? '/'}portraits/${id}.jpg` : null;
  c.order = c.orders[0];
  c.story = c.orders[0].story;
  const L = c.lines;
  c.reactions = { great: L.delighted[0], good: L.impressed[0], meh: L.disappointed[0], bad: L.disappointed[1] };
}
export const CLIENT_IDS = Object.keys(CLIENTS);
export const CLIENTS_BY_TIER = Object.fromEntries(Object.keys(TIERS).map((t) => [t, CLIENT_IDS.filter((id) => CLIENTS[id].tier === t)]));

// Which clients walk in on which night (Phase 7 grows this into a schedule by reputation).
export const NIGHTS = {
  1: ['ylva', 'bram', 'marta'],
  2: ['pip', 'kestrel', 'dorn'],
  3: ['hamish', 'aldric', 'corva'],
  4: ['elsbeth', 'seraphine', 'osric'],
};
