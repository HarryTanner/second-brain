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
    const mk = SB.create;
    const c1 = mk('city', { title: 'Writing', x: 0, y: 0, hue: 0, body: 'Example city. Delete it whenever you like.' });
    const c2 = mk('city', { title: 'Memory', x: 1700, y: 300, hue: 1 });
    const q = mk('question', { title: 'Why did writing begin with lists?', city: c1.id, x: -200, y: 160 });
    const idea = mk('idea', { title: 'A list is an argument without connectives', city: c1.id, x: 180, y: 240 });
    const q2 = mk('question', { title: 'Is a library a memory or a way of forgetting?', city: c2.id, x: 1600, y: 480 });
    const r1 = mk('research', { source: 'schmandtbesserat1992before', questions: [q.id] });
    const r2 = mk('research', { source: 'goody1977domestication', questions: [q.id] });
    const r3 = mk('research', { source: 'eco2009infinity', questions: [q.id, idea.id] });
    const note = (r, kind, locator, body, extra) => mk('note', { kind, source: r.source, locator, research: r.id, body, ...extra });
    const n1 = note(r1, 'fact', '', 'Small clay tokens were used to count goods in the ancient Near East long before writing existed.');
    const n2 = note(r1, 'observation', '', 'Marks pressed into clay came to stand in for the tokens themselves: accounting first, language later.');
    const n3 = note(r2, 'observation', 'ch. 5', 'Goody treats the list as a form that belongs to writing rather than speech: it lifts words out of the sentence so they can be sorted and inspected.');
    const n4 = note(r2, 'observation', 'ch. 5', 'A list has a clear beginning and end, and can be read in more than one direction.');
    const n5 = note(r3, 'observation', '', 'Eco separates practical lists (an inventory of real things, finite) from poetic lists that gesture at something too large to enumerate.');
    const n6 = mk('note', { kind: 'observation', body: 'My own lists of quotations already behave like arguments: the order and the neighbours change what each line means.' });
    const n7 = mk('note', { kind: 'observation', author: 'ai', agent: 'example', body: 'An AI-written note looks like this: the dashed cyan ring marks anything not written by you.' });
    SB.connect(q.id, n6.id); SB.connect(idea.id, n6.id); SB.connect(q.id, n7.id);
    const l1 = mk('list', { title: 'Lists come before prose', items: [n1.id, n2.id, n3.id], city: c1.id, x: -380, y: 300, hue: 3,
      body: 'Counting produces the list; the list is already there when sentences arrive.' });
    const l2 = mk('list', { title: 'What a list does to its items', items: [n3.id, n4.id, n5.id, n6.id], city: c1.id, x: 20, y: 380, hue: 2,
      body: 'Each of these says the list changes the thing listed by taking it out of its sentence.' });
    const l3 = mk('list', { title: 'Towards a theory of the Babylonian List', items: [l1.id, l2.id], city: c1.id, x: -180, y: 480, hue: 4,
      body: 'A list of lists: origin first, then effect.' });
    SB.connect(q.id, l1.id); SB.connect(q.id, l2.id); SB.connect(idea.id, l2.id); SB.connect(q.id, l3.id);
    SB.connect(q.id, idea.id, 'the answer may be formal, not historical');
    SB.connect(idea.id, q2.id, 'a catalogue is a list too');
    await SB.store.flush();
  };
})(window.SB);
