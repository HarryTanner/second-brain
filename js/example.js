/* Second Brain — a small example brain, so the map is not empty the first time. Sample content only. */
(function (SB) {
  const BIB = [
    { id: 'goody1977domestication', 'citation-key': 'goody1977domestication', type: 'book', title: 'The Domestication of the Savage Mind',
      author: [{ family: 'Goody', given: 'Jack' }], issued: { 'date-parts': [[1977]] }, publisher: 'Cambridge University Press', 'publisher-place': 'Cambridge' },
    { id: 'schmandtbesserat1992before', 'citation-key': 'schmandtbesserat1992before', type: 'book', title: 'Before Writing, Volume I: From Counting to Cuneiform',
      author: [{ family: 'Schmandt-Besserat', given: 'Denise' }], issued: { 'date-parts': [[1992]] }, publisher: 'University of Texas Press', 'publisher-place': 'Austin' },
    { id: 'eco2009infinity', 'citation-key': 'eco2009infinity', type: 'book', title: 'The Infinity of Lists',
      author: [{ family: 'Eco', given: 'Umberto' }], issued: { 'date-parts': [[2009]] }, publisher: 'Rizzoli', 'publisher-place': 'New York' },
  ];
  SB.loadExample = async () => {
    await SB.store.writeBib('example.json', JSON.stringify(BIB, null, 2));
    await SB.bib.load();
    const mk = SB.create, G = 'goody1977domestication', SCH = 'schmandtbesserat1992before', ECO = 'eco2009infinity';
    const s1 = mk('source', { key: SCH, x: -560, y: 380 }), s2 = mk('source', { key: G, x: -40, y: 400 }), s3 = mk('source', { key: ECO, x: 420, y: 380 });
    const q = mk('question', { title: 'Why did writing begin with lists?', x: -60, y: -300 });
    const n1 = mk('note', { kind: 'fact', x: -640, y: 180, body: 'Small clay tokens were used to count goods in the ancient Near East long before writing existed. [@' + SCH + ']' });
    const n2 = mk('note', { kind: 'observation', x: -420, y: 240, body: 'Marks pressed into clay came to stand in for the tokens themselves: accounting first, language later. [@' + SCH + ']' });
    const n3 = mk('note', { kind: 'observation', x: -140, y: 180, body: 'Goody treats the list as a form that belongs to writing rather than speech: it lifts words out of the sentence so they can be sorted and inspected. [@' + G + ', ch. 5]' });
    const n4 = mk('note', { kind: 'observation', x: 100, y: 240, body: 'A list has a clear beginning and end, and can be read in more than one direction. [@' + G + ', ch. 5]' });
    const n5 = mk('note', { kind: 'observation', x: 380, y: 180, body: 'Eco separates practical lists (an inventory of real things, finite) from poetic lists that gesture at something too large to enumerate. [@' + ECO + ']' });
    const n6 = mk('note', { kind: 'observation', x: 640, y: 60, body: 'My own lists of quotations already behave like arguments: the order and the neighbours change what each line means.' });
    const n7 = mk('note', { kind: 'observation', author: 'ai', agent: 'example', x: 760, y: -300, body: 'An AI-written note looks like this: the dashed cyan ring marks anything not written by you.' });
    const x1 = mk('connection', { title: 'Lists come before prose', members: [n1.id, n2.id, n3.id], x: -400, y: -20, hue: 3,
      body: 'Counting produces the list; the list is already there when sentences arrive.' });
    const x2 = mk('connection', { title: 'A list is an argument without connectives', members: [n3.id, n4.id, n5.id, n6.id], x: 260, y: -20, hue: 2,
      body: 'Each of these says the list changes the thing listed by taking it out of its sentence. Compare [@' + G + ', ch. 5] with [@' + ECO + '].' });
    const x3 = mk('connection', { title: 'Towards a theory of the Babylonian List', members: [x1.id, x2.id, q.id], x: -60, y: -160, hue: 4,
      body: 'A connection between connections: origin first, then effect.' });
    const x4 = mk('connection', { members: [q.id, n7.id], x: 600, y: -300 });
    const q2 = mk('question', { title: 'Is a library a memory or a way of forgetting?', x: 1560, y: 140 });
    const n8 = mk('note', { kind: 'observation', x: 1700, y: 300, body: 'A catalogue records what was kept, and so quietly records what was not.' });
    const x5 = mk('connection', { title: 'A catalogue is a list too', members: [x2.id, q2.id, n8.id], x: 1180, y: 60, hue: 1 });
    mk('hub', { title: 'Writing', x: -60, y: -520, hue: 0, body: 'Example hub. Delete it whenever you like; what it groups stays.',
      members: [q.id, n1.id, n2.id, n3.id, n4.id, n5.id, n6.id, x1.id, x2.id, x3.id, s1.id, s2.id, s3.id] });
    mk('hub', { title: 'Memory', x: 1560, y: -120, hue: 1, members: [q2.id, n8.id, x5.id, x2.id] });   // x2 belongs to both hubs
    void x4;
    for (const e of SB.db.ents.values()) { e.x = Math.round(e.x * 1.75); e.y = Math.round(e.y * 1.7); }   // room for the full texts
    SB.separate();
    await SB.store.flush();
  };
})(window.SB);
