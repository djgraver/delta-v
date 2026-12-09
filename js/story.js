'use strict';
// ---------- main story: stages ----------
// target: a location id the nav computer should point at (or a system id for jumps/warps)
const MAIN = [
  { title: 'First Light', obj: 'Talk to Chief Bram at Port Halden.', target: 'halden' },
  { title: 'First Light', obj: 'Launch from Port Halden and reach a stable orbit: periapsis above 75 km.', target: 'halden_orb' },
  { title: 'First Light', obj: 'Rendezvous and dock with Halden Orbital (180 km).', target: 'halden_orb' },
  { title: 'The Shard', obj: 'Deliver 4 t of medical supplies to Cinder Yard (520 km orbit).', target: 'cinder' },
  { title: 'Through the Gate', obj: 'Fly to Veyra Gate (2,600 km), activate it and jump to Kessan.', target: 'veyra_gate' },
  { title: 'Through the Gate', obj: 'Dock with Kessan Exchange.', target: 'kessan_ex' },
  { title: 'Survey Gear', obj: 'Land the survey crates at Dune Spire on the surface of Kessan.', target: 'dune_spire' },
  { title: 'Ambush', obj: 'Return to orbit. Something is waiting above Kessan.', target: 'kessan_ex' },
  { title: 'Ambush', obj: 'Report to Director Arbeth at Kessan Exchange.', target: 'kessan_ex' },
  { title: 'Aurora', obj: 'Take the shard to Dr. Lisk at Aurora Ring, Thule. Route: Kessan Gate → Veyra Gate → Thule, or via Ashfall.', target: 'aurora' },
  { title: 'The Halcyon', obj: 'Climb above 300 km, press J and warp to the Wreck of the Halcyon.', target: 'halcyon' },
  { title: 'The Halcyon', obj: 'Destroy the defense drones and dock with the wreck.', target: 'halcyon_wreck' },
  { title: 'Hollow Lantern', obj: 'Warp to the Lantern Nebula and dock at Hollow Lantern.', target: 'hollow_lantern' },
  { title: 'The Choir', obj: 'Warp to the Choir. Win the battle.', target: 'choir' },
  { title: 'The Choir', obj: 'Dock with the Choir Core.', target: 'choir_core' },
  { title: 'Free Flight', obj: 'The story is told. Trade, hunt bounties, run passengers and finish side jobs. The Reach is yours.', target: null }
];

// ---------- side quests ----------
const SIDE = {
  readings: { title: 'Gate Readings', giver: 'lisk', steps: ['Pass within 2 km of all four gates: Veyra, Kessan, Thule, Ashfall.', 'Return to Dr. Lisk at Aurora Ring.'] },
  pell: { title: "Pell's Lost Hauler", giver: 'pell', steps: ['Destroy the raiders hiding in the Driftrock Belt.', "Return to Old Pell at Pell's Rest."] },
  quiet: { title: 'Quiet Cargo', giver: 'ussk', steps: ['Carry 4 t of sealed cargo to Halden Orbital (Veyra) without getting caught.', 'Return to Ussk at Blackwake Den.'] }
};

// ---------- dialogues ----------
// node: { who: charId|'me', t: string|fn, c: [choices], next, fx }
// choice: { t, go, fx, if, end }
const DIALOGS = {
  oki_intro: {
    npc: 'oki', nodes: {
      start: { t: "Morning, {name}. You look like you slept in a cargo crate. Pad Three is cleared. Ilsa's Wren is fueled, and the paperwork says she's yours now.", c: [{ t: 'Any word from Ilsa?', go: 'ilsa' }, { t: 'Mine? She just signed it over?', go: 'mine' }] },
      mine: { t: "Filed a transfer of title the night before she launched. Like she knew she wasn't coming back. Don't read into it. Ilsa never did anything without three reasons, and she only ever told you one.", c: [{ t: 'Where did she go?', go: 'ilsa' }] },
      ilsa: { t: "Flight plan said Halden Orbital. She never docked. Six weeks now. Concord calls the gate logs 'inconclusive', which is Concord for 'go away'.", c: [{ t: 'Inconclusive how?', go: 'logs' }, { t: "Then I'm going up to Halden Orbital.", go: 'brief' }] },
      logs: { t: "The gates have been flickering. Ships go in, come out late, come out wrong. Nobody official will say it out loud. Maybe she got caught in one. Maybe not.", c: [{ t: 'Then I start at Halden Orbital.', go: 'brief' }] },
      brief: { t: "Then listen, because the Wren doesn't forgive. Three drives on that hull. Down here in the thick air your ATMOSPHERIC JETS do the lifting. Hold W to burn, A and D to turn. Climb first.", c: [{ t: 'And higher up?', go: 'brief2' }] },
      brief2: { t: "Past fifteen kilometres or so the jets choke. That's when the PULSE THRUSTERS bite. They hammer the thin air and they drink fuel. Tip over to the east, to the right, and build speed sideways, not just up.", c: [{ t: 'And in space?', go: 'brief3' }] },
      brief3: { t: "Above sixty the air is gone and the pulses go quiet. Light the SPACE DRIVE. Burn prograde until your lowest point, your periapsis, is out of the air. Seventy-five kilometres or better. Then you're orbiting, not falling.", c: [{ t: 'Does the ship switch drives itself?', go: 'brief4' }, { t: 'Understood.', go: 'brief4' }] },
      brief4: { t: "On AUTO it picks the best drive for the air you're in. You can force one with 1, 2 or 3. M opens the orbit map, H shows every control. Now go. Halden Orbital is the bright one, a hundred and eighty kilometres up.", c: [{ t: '[Head to the pad]', end: true, fx: () => setStage(1) }] }
    }
  },
  oki_orbit: {
    npc: 'oki', comm: true, nodes: {
      start: { t: "That's an orbit, {name}! Ilsa would be pretending she wasn't proud. Now, Halden Orbital. It's your target already. Open the map with M.", c: [{ t: 'How do I catch it?', go: 'how' }, { t: 'On my way.', end: true }] },
      how: { t: "You don't chase a station, you get ahead of it. Lower orbits are faster. The target panel shows a TRANSFER window: when it hits zero, burn prograde for the shown delta-v and you'll rise to meet it.", c: [{ t: 'And when I get close?', go: 'how2' }] },
      how2: { t: "Hold C to swing round against your relative velocity and burn it down. Then V points you at the station. Drift in slow. Inside three hundred metres, under twelve metres a second, press L.", c: [{ t: '[Got it]', end: true }] }
    }
  },
  tamsin_1: {
    npc: 'tamsin', nodes: {
      start: { t: "You've got Ilsa's walk. Drink? No? Smart. I'm Tamsin. I run the Low Orbit, and I've been holding something for her.", c: [{ t: 'You knew Ilsa?', go: 'knew' }] },
      knew: { t: "Everybody up here knew Ilsa. Half of them owed her money and she owed the other half. She left this with me.\n\nA sliver of dark crystal slides across the bar.\n\nA data shard. Encrypted six ways from Sunday. She said if she didn't come back, it went to you.", c: [{ t: "What's on it?", go: 'shard' }] },
      shard: { t: "No idea, and I like it that way. But you won't crack it on a pilot's wage. Here's honest work to start: Cinder Yard needs medical supplies hauled up. Four tons. Higher orbit than here, so it'll teach you to chase.", c: [{ t: "I'll take it.", go: 'take' }, { t: "What's the pay?", go: 'pay' }] },
      pay: { t: "Eighteen hundred, and the foreman owes me, so he'll pay on time. Cinder Yard sits at five hundred twenty kilometres.", c: [{ t: 'Deal.', go: 'take' }] },
      take: { t: "Cargo's loading now. And {name}? Commander Varn of the Concord has been asking about Ilsa. If she finds you, be careful what you say.", fx: () => { storyGiveMedCargo(); setStage(3); }, c: [{ t: '[Leave]', end: true }] }
    }
  },
  dace_1: {
    npc: 'dace', nodes: {
      start: { t: "Medical crates! You're a lifesaver, literally. Two of my riggers got cooked by a gate flicker last week.", c: [{ t: 'A gate flicker hurt them?', go: 'flick' }, { t: '[Take payment]', go: 'pay' }] },
      flick: { t: "Veyra Gate spat a hauler out backwards. Half the hull was a week older than the other half. Don't ask me how. Ask the Concord. They won't answer you either.", c: [{ t: '[Take payment]', go: 'pay' }] },
      pay: { t: "There's your eighteen hundred. Ilsa used to dock here. If she's in trouble, I hope you find her.", fx: () => { storyCompleteMed(); }, c: [{ t: '[Leave]', end: true, fx: () => queueDialog('varn_1') }] }
    }
  },
  varn_1: {
    npc: 'varn', comm: true, nodes: {
      start: { t: "This is Commander Sela Varn, Concord Authority. You're flying a ship registered to Ilsa Marr. I'd like to know why.", c: [{ t: "She left it to me. I'm looking for her.", go: 'honest' }, { t: 'Bought it at auction. Never met her.', go: 'lie' }, { t: "That's my business, Commander.", go: 'rude' }] },
      honest: { t: "Then we want the same thing. Marr was investigating the gate failures for us, off the books. She found something, and then she vanished. If she contacted you, I need to know.", c: [{ t: 'She left me an encrypted shard.', go: 'shard', fx: () => { addRep('concord', 10); setFlag('toldVarn'); } }, { t: 'Nothing yet.', go: 'nothing', fx: () => addRep('concord', 3) }] },
      shard: { t: "Then guard it. The only decryption rigs outside Concord labs belong to the Meridian Combine, at Kessan Exchange. Ours are... compromised. I can't say more on an open channel. Go through Veyra Gate to Kessan, and report anything you learn.", next: 'end1' },
      nothing: { t: "If that changes, you call me. The gates are failing, pilot. When they go, a lot of people stop being able to get home. For what it's worth, Marr's last logged run was to Kessan.", next: 'end1' },
      lie: { t: "Our registry says otherwise, but fine. A word of advice: whatever Marr was carrying, people will kill for it. Her last logged run was to Kessan.", fx: () => { addRep('concord', -5); addRep('clans', 5); }, next: 'end1' },
      rude: { t: "It became my business when the gates started eating ships. Don't make me your enemy. Marr's last run was to Kessan. Do with that what you like.", fx: () => { addRep('concord', -10); addRep('clans', 5); }, next: 'end1' },
      end1: { who: 'sys', t: 'New objective: fly to Veyra Gate, 2,600 km up, and jump to Kessan. Gate toll: 150 cr.', fx: () => setStage(4), c: [{ t: '[End transmission]', end: true }] }
    }
  },
  arbeth_1: {
    npc: 'arbeth', nodes: {
      start: { t: "Ah. The pilot with the shard. Don't look surprised; nothing passes through Kessan without the Combine noticing. Quill Arbeth, Director of Logistics. Sit.", c: [{ t: 'You know about the shard?', go: 'know' }, { t: "I'm not here to chat.", go: 'blunt' }] },
      know: { t: "I know Ilsa Marr flew for me once. I know she took something that wasn't hers. And I know my decryption rigs are the only ones that could read it. So let's be civilized.", c: [{ t: 'What do you want?', go: 'deal' }] },
      blunt: { t: "Then let's skip to the part where you need me. My rigs can read that shard. Nobody else's can.", c: [{ t: 'What do you want?', go: 'deal' }] },
      deal: { t: "A small courier job. Six tons of survey equipment down to Dune Spire, on the surface. Thin air on Kessan, pilot, and the gravity is kind. Deliver it, and I run your shard.", c: [{ t: 'Deal.', go: 'accept' }, { t: 'Why not send your own pilots?', go: 'why' }] },
      why: { t: "Because my pilots are being shot at. Clan raiders keep hitting Combine freight. A ship in Marr's colors? They won't touch you. Probably.", c: [{ t: "Fine. I'll do it.", go: 'accept' }] },
      accept: { t: "Splendid. The crates are sealed. Please keep them that way.", fx: () => { addRep('combine', 5); storyGiveCrates(); setStage(6); }, c: [{ t: '[Leave]', end: true }] }
    }
  },
  quay_1: {
    npc: 'quay', nodes: {
      start: { t: "Marisol Quay, Dune Spire logistics. You're the Combine drop? You're late, but you're not a raider, so you're welcome.", c: [{ t: 'Where does this go?', go: 'where' }] },
      where: { t: "The deep pit, east of the Spire. The Combine has been digging for months. Not for ore. They hit something under the dunes that hums.", c: [{ t: '[Inspect the crates first]', go: 'inspect' }, { t: '[Hand them over]', go: 'hand' }] },
      inspect: { t: "Hey, those are sealed. Oh.\n\nInside: lattice coils, cold to the touch, stamped with Combine sigils and two words. RESONANCE TAP.\n\nThose are gate parts. Tuned gate parts. Why would anyone tune a gate from the ground?", fx: () => setFlag('inspected'), c: [{ t: '[Reseal them and hand over]', go: 'hand' }, { t: '[Keep one coil as evidence]', go: 'keep' }] },
      keep: { t: "I didn't see that. Take it and go. If the Combine asks, a crate cracked on landing.", fx: () => { setFlag('coil'); addRep('combine', -5); }, next: 'hand' },
      hand: { t: "Signed for. Arbeth pays when you're back up top. Fly careful. Raiders have been circling the Exchange.", fx: () => { storyDeliverCrates(); setStage(7); }, c: [{ t: '[Leave]', end: true }] }
    }
  },
  rook_hail: {
    npc: 'rook', comm: true, nodes: {
      start: { t: "Wren! Hold fire! I know that ship. That's Ilsa Marr's ship. Are you Combine now?", c: [{ t: "I'm Ilsa's student. Who are you?", go: 'who' }, { t: 'You attacked me first!', go: 'attacked' }, { t: '[Keep firing]', go: 'fight' }] },
      who: { t: "Rook. Ashen Clans. Ilsa flew with us when it mattered. Listen: whatever Arbeth is paying you, it's to dig deeper into something that's killing the gates. Those crates you dropped? Tap coils.", c: [{ t: 'Prove it.', go: 'prove' }, { t: "I'll hear you out. Stand down.", go: 'peace' }] },
      attacked: { t: "We hit Combine haulers. You were flying Combine cargo. Fair's fair. But I won't kill Ilsa's kid.", c: [{ t: 'Then stand down.', go: 'peace' }, { t: '[Keep firing]', go: 'fight' }] },
      prove: { t: "Ask Arbeth where the hum comes from. Ask him why the gates flicker every time Dune Spire runs a shift. Then come find us. Lantern Nebula. You'll need a warp drive.", c: [{ t: "I'll think about it. Stand down.", go: 'peace' }] },
      peace: { t: "Clans, break off. We're done here. Luck, Wren.", fx: () => { addRep('clans', 15); addRep('combine', -5); setFlag('rookPeace'); storyRookRetreat(); setStage(8); }, c: [{ t: '[End transmission]', end: true }] },
      fight: { t: "Your funeral. Clans, light them up!", fx: () => { addRep('combine', 10); addRep('clans', -15); setFlag('rookFight'); setStage(8); }, c: [{ t: '[End transmission]', end: true }] }
    }
  },
  arbeth_2: {
    npc: 'arbeth', nodes: {
      start: { t: () => flag('rookFight') ? "You fought off the raiders. Excellent. The Combine remembers its friends." : "Word is you let the raiders fly away. Interesting choice. I'll overlook it. For now.", next: 'shard' },
      shard: { t: "Now, your shard. My rigs cracked the outer layer. It's a navigation packet, coordinates in deep space beyond the gates. But the inner key is quantum-locked. Concord science. Only Dr. Lisk's lab at Aurora Ring, on Thule, could read it.", c: [{ t: "Your 'survey gear' was gate tuning coils, Arbeth.", go: 'confront', if: () => flag('inspected') }, { t: 'Thule it is.', go: 'pay' }] },
      confront: { t: "Was it? Then you understand how much depends on discretion. Gates are infrastructure. Infrastructure needs maintenance. Ask questions in the wrong rooms and you'll find ships that stop coming home. Is that understood?", c: [{ t: 'Understood.', go: 'pay', fx: () => addRep('combine', 5) }, { t: 'That sounded like a threat.', go: 'threat', fx: () => { addRep('combine', -10); setFlag('defiant'); } }] },
      threat: { t: "It was advice. Here is your payment.", next: 'pay' },
      pay: { t: "Twenty-five hundred for the delivery. Thule is through Veyra Gate. Do give Dr. Lisk my regards. She hates me.", fx: () => { addCr(2500); setStage(9); }, c: [{ t: '[Leave]', end: true }] }
    }
  },
  lisk_1: {
    npc: 'lisk', nodes: {
      start: { t: "Is that the Wren? Ilsa's Wren? Oh, thank the void. I'm Yeva Lisk. Ilsa was helping me measure the gates. She stopped answering six weeks ago.", c: [{ t: 'She left me a shard.', go: 'shard' }] },
      shard: { t: "Give it here. Hold still, I'm feeding it to the interferometer...\n\nThere. Coordinates. A wreck in deep space: the Halcyon, a Combine survey ship listed as lost two years ago. Ilsa marked it twice.", c: [{ t: "How do I get there? It's off the gate network.", go: 'warp' }] },
      warp: { t: "With this. My prototype warp drive. It folds the ship along the gate fields without using a gate. It's mostly tested. I'm installing it on your ship, with six warp cells. Press J in high orbit to spin it up.", fx: () => { storyInstallWarp(); addRep('concord', 5); setStage(10); }, c: [{ t: 'Mostly tested?', go: 'mostly' }, { t: 'Thank you, Doctor.', go: 'bye' }] },
      mostly: { t: "Ninety percent of the test pigeons came back. Kidding. It's fine. Get above three hundred kilometres before you spin it up; gravity wells fold badly.", next: 'bye' },
      bye: { t: "And {name}, the gate readings are getting worse. Whatever Ilsa found, find it faster.", c: [{ t: '[Leave]', end: true }] }
    }
  },
  halcyon_log: {
    npc: 'rec', nodes: {
      start: { who: 'sys', t: "The Halcyon's bridge is dark and cold. One console still blinks: a recorded message, keyed to the Wren's transponder.", c: [{ t: '[Play it]', go: 'l1' }] },
      l1: { t: "If you're hearing this, it's you, kid. Of course it's you.", c: [{ t: '[Keep listening]', go: 'l2' }] },
      l2: { t: "The Halcyon found it first. Out in the dark there's a structure older than anything human. We call it the Choir. It sings, and the gates are tuned to its song. That's why they work at all.", c: [{ t: '[Keep listening]', go: 'l3' }] },
      l3: { t: "The Combine found out. They're building a tap, pulling power off the Choir to run a private gate network nobody else can use. Every time they pull, the public gates go out of tune. Ships die. They know.", c: [{ t: '[Keep listening]', go: 'l4' }] },
      l4: { t: "I'm going to the Clans at the Lantern Nebula. They're the only ones who'll fight. Coordinates are in this log. Don't trust Arbeth. And kid, don't trust Varn all the way either. The Concord wants the Choir too.", fx: () => { unlockWarp('lantern'); setStage(12); }, c: [{ t: '[End recording]', end: true }] }
    }
  },
  ilsa_reunion: {
    npc: 'ilsa', nodes: {
      start: { t: "Well. Look at you. Took you long enough.", c: [{ t: "Ilsa! You're alive!", go: 'alive' }, { t: 'You left me your debts.', go: 'debts' }] },
      alive: { t: "Mostly. The Combine shot the Halcyon's escape pod out from under me. Rook's people picked me up. Sorry about the silence. Every channel was being read.", next: 'plan' },
      debts: { t: "And my ship, and a shard, and a mystery. You're welcome.", next: 'plan' },
      plan: { who: 'rook', t: "Enough reunion. Arbeth's tap goes live in days. When it does, the public gates fail for good. Only the Combine flies after that.", c: [{ t: 'So what do we do?', go: 'options' }] },
      options: { t: "Three roads, kid, and you're the one with a ship that can reach the Choir. Call Varn and bring the Concord fleet. Ride with Rook and the Clans and blow the tap ourselves. Or... sell us all to Arbeth for a fortune. I'd never forgive you.", c: [
        { t: 'Call the Concord. This needs a real fleet.', go: 'concord' },
        { t: 'We fly with the Clans. We end the tap ourselves.', go: 'clans' },
        { t: '...Arbeth would pay well for this.', go: 'combine' }] },
      concord: { who: 'rook', t: "Varn will take the Choir for herself, you know that. But she'll stop the tap. Fine. I'll keep my people out of her way.", fx: () => { setFlag('route', 'concord'); addRep('concord', 20); addRep('clans', -5); unlockWarp('choir'); setStage(13); }, next: 'go' },
      clans: { who: 'rook', t: "Ha! Now that's Ilsa's student. My raiders will meet you at the Choir. Bring everything you've got.", fx: () => { setFlag('route', 'clans'); addRep('clans', 25); addRep('concord', -10); addRep('combine', -20); unlockWarp('choir'); setStage(13); }, next: 'go' },
      combine: { t: "...You don't mean that.", c: [{ t: "I do. Sorry, Ilsa.", go: 'betray' }, { t: "No. Bad joke. We fly with Rook.", go: 'clans' }] },
      betray: { who: 'rook', t: "Then get off my station before I change my mind about killing Ilsa's kid.", fx: () => { setFlag('route', 'combine'); addRep('combine', 40); addRep('clans', -60); addRep('concord', -20); addCr(15000); unlockWarp('choir'); setStage(13); }, next: 'betray2' },
      betray2: { who: 'sys', t: "A private Combine channel opens. Arbeth: \"A wise decision. 15,000 credits, as a down payment. Meet my fleet at the Choir and help me finish this.\"", c: [{ t: '[Leave]', end: true }] },
      go: { t: "I'll be on your wing at the Choir. Warp out when you're ready, kid. Top off your shields first.", c: [{ t: '[Leave]', end: true }] }
    }
  },
  finale_concord: {
    npc: 'varn', nodes: {
      start: { t: "The tap is slag and the Combine fleet is running. The gates are already retuning; I can hear it in the comm static. Good flying, {name}.", c: [{ t: 'What happens to the Choir now?', go: 'choir' }] },
      choir: { t: "The Concord will hold it. For safekeeping. A thing this important can't be left for the next Arbeth.", c: [{ t: 'The Choir belongs to everyone, Commander.', go: 'open', fx: () => { addRep('concord', -5); addRep('clans', 10); } }, { t: 'Keep it safe.', go: 'safe', fx: () => addRep('concord', 10) }] },
      open: { t: "...We'll see. You've earned the right to say it, at least.", next: 'end' },
      safe: { t: "We will. And the Concord doesn't forget who stood with it.", next: 'end' },
      end: { who: 'ilsa', t: "Not bad, kid. Not bad at all. Keep the Wren. I'm getting a bigger one.", fx: () => storyFinish(), c: [{ t: '[The End. Keep flying.]', end: true }] }
    }
  },
  finale_clans: {
    npc: 'rook', nodes: {
      start: { t: "Tap's slag! Listen to that. The Choir sings clean. Every gate in the Reach just took a breath.", c: [{ t: "We did it.", go: 'ilsa' }] },
      ilsa: { who: 'ilsa', t: "You did it. Concord and Combine will both come sniffing. Let them. The Clans will keep the Choir free, and so will you.", c: [{ t: "Free for everyone.", go: 'end', fx: () => addRep('clans', 10) }] },
      end: { t: "Drinks at the Lantern, forever, on me. Fly free, Wren.", fx: () => storyFinish(), c: [{ t: '[The End. Keep flying.]', end: true }] }
    }
  },
  finale_combine: {
    npc: 'arbeth', nodes: {
      start: { t: "Magnificent. The tap is ours, the Clans are scattered, and Ilsa Marr is finally out of my ledger. You're a rich pilot, {name}.", c: [{ t: 'And the public gates?', go: 'gates' }] },
      gates: { t: "They'll work. When we say, for whom we say, at the price we say. That's not tyranny. That's logistics.", c: [{ t: '...Pay me.', go: 'end' }] },
      end: { who: 'sys', t: "45,000 credits arrive. Somewhere far off, the Choir's song bends a little flatter. The Reach will remember who tuned it.", fx: () => { addCr(25000); storyFinish(); }, c: [{ t: '[The End. Keep flying.]', end: true }] }
    }
  },
  // ---------- side quests ----------
  lisk_side: {
    npc: 'lisk', nodes: {
      start: { t: () => side('readings') === 1 ? "You got readings from all four gates? Let me see... oh, that's worse than I feared. And exactly what I needed. Thank you." : "If you're flying the gate lanes anyway, would you carry my sensor package? Pass within two kilometres of all four gates: Veyra, Kessan, Thule and Ashfall.", c: [
        { t: "I'll do it.", go: 'ok', if: () => side('readings') === undefined },
        { t: '[Hand over the readings]', go: 'done', if: () => side('readings') === 1 },
        { t: 'Maybe later.', end: true, if: () => side('readings') !== 1 }] },
      ok: { t: "Wonderful. The package logs on its own. Six thousand credits when you're done.", fx: () => setSide('readings', 0), c: [{ t: '[Leave]', end: true }] },
      done: { t: "Six thousand, as promised. And I'll tell Commander Varn you've been useful. She likes useful.", fx: () => { addCr(6000); addRep('concord', 10); setSide('readings', 2); }, c: [{ t: '[Leave]', end: true }] }
    }
  },
  pell_side: {
    npc: 'pell', nodes: {
      start: { t: () => side('pell') === 1 ? "You got 'em? Ha! My hauler's still scrap, but scrap I can sell. Here. You earned it." : "Raiders. Took my hauler, shot my boy's suit full of holes, and now they squat in my belt like they own it. You've got guns. I've got credits.", c: [
        { t: "I'll clear them out.", go: 'ok', if: () => side('pell') === undefined },
        { t: '[Collect reward]', go: 'done', if: () => side('pell') === 1 },
        { t: 'Not now.', end: true, if: () => side('pell') !== 1 }] },
      ok: { t: "They're hiding in the thick rock, ten or so klicks out from here. I'll mark it. Four thousand when they're dust.", fx: () => setSide('pell', 0), c: [{ t: '[Leave]', end: true }] },
      done: { t: "Four thousand credits and five tons of the good ore. Come back anytime, pilot.", fx: () => { addCr(4000); giveCargo('ore', 5); setSide('pell', 2); }, c: [{ t: '[Leave]', end: true }] }
    }
  },
  ussk_side: {
    npc: 'ussk', nodes: {
      start: { t: () => side('quiet') === 1 ? "Sssso. The cargo arrived unseen. Ussk is pleased. Ussk pays." : "Patient one sees a pilot with an empty hold. Four tonsss of sealed cargo, to Halden Orbital. Concord customs scan. Do not be scanned.", c: [
        { t: "What's in it?", go: 'what', if: () => side('quiet') === undefined },
        { t: '[Collect payment]', go: 'done', if: () => side('quiet') === 1 },
        { t: 'Goodbye.', end: true, if: () => side('quiet') !== 1 }] },
      what: { t: "Nothing that bites. Five thousand credits. If they catch you, Ussk never met you.", c: [{ t: "I'll carry it.", go: 'ok' }, { t: 'No thanks.', end: true }] },
      ok: { t: "Patience and speed. Both, if you can.", fx: () => storyGiveQuiet(), c: [{ t: '[Leave]', end: true }] },
      done: { t: "Five thousand. And the Clans hear Ussk speak well of you.", fx: () => { addCr(5000); addRep('clans', 10); setSide('quiet', 2); }, c: [{ t: '[Leave]', end: true }] }
    }
  },
  tamsin_rumor: {
    npc: 'tamsin', nodes: {
      start: { t: () => G.upg.warp ? "Got yourself a warp drive, I see. Then here's something for you: Old Pell runs a mining outpost in the Driftrock Belt. He's got raider trouble and money. I'm putting the coordinates in your nav computer." : "Still flying gate lanes? Fine work, honest work. Come back when you can fly where the gates don't go. I hear things.", fx: () => { if (G.upg.warp) unlockWarp('driftrock'); }, c: [{ t: '[Leave]', end: true }] }
    }
  },
  customs: {
    npc: 'varn', comm: true, nodes: {
      start: { who: 'traffic', t: "Concord customs scan in progress... Contraband detected in your hold.", c: [{ t: '[Continue]', go: 'fine' }] },
      fine: { who: 'traffic', t: () => 'Your contraband has been seized and a fine of ' + fmtCr(customsFine()) + ' applied. Concord standing reduced.', fx: () => storyCustomsPenalty(), c: [{ t: '[Leave]', end: true }] }
    }
  }
};
