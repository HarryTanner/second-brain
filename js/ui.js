/* Second Brain — dialogs: form, searchable picker, info. All return promises. */
(function (SB) {
  const { h } = SB, ui = (SB.ui = {});
  function open(content, finish) {
    const d = document.getElementById('dlg');
    d.replaceChildren(content);
    d.oncancel = (e) => { e.preventDefault(); finish(null); };
    if (!d.open) d.showModal();
    return d;
  }
  const once = (res) => { let done = false; return (v) => { if (done) return; done = true; document.getElementById('dlg').close(); res(v); }; };

  /* fields: [{name, label, type:'text'|'textarea'|'select', value, options:[[value,label]], required, placeholder, help}] */
  ui.form = (title, fields, ok = 'Save', message) => new Promise((res) => {
    const finish = once(res), inputs = {};
    const form = h('form', { onsubmit: (e) => { e.preventDefault(); const v = {}; for (const k in inputs) v[k] = inputs[k].value.trim(); finish(v); } },
      h('h2', {}, title), message && h('p', { class: 'muted' }, message),
      fields.map((f) => {
        const el = f.type === 'textarea' ? h('textarea', { rows: f.rows || 4, placeholder: f.placeholder, required: f.required })
          : f.type === 'select' ? h('select', {}, f.options.map((o) => h('option', { value: o[0] }, o[1])))
          : h('input', { type: 'text', placeholder: f.placeholder, required: f.required, autocomplete: 'off' });
        if (f.value != null) el.value = f.value;
        if (f.type === 'textarea') el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) form.requestSubmit(); });
        inputs[f.name] = el;
        return h('label', { class: 'f' }, h('span', {}, f.label), el, f.help && h('small', {}, f.help));
      }),
      h('div', { class: 'row end' }, h('button', { type: 'button', class: 'ghost', onclick: () => finish(null) }, 'Cancel'), h('button', { type: 'submit', class: 'primary' }, ok)));
    open(form, finish);
    const first = form.querySelector('input,textarea,select'); first && first.focus();
  });
  ui.confirm = (title, message, ok = 'Delete') => ui.form(title, [], ok, message).then((v) => !!v);

  /* items: [{id, label, sub, badge}] -> resolves the chosen id, {action} for a footer button, or null. */
  ui.pick = (title, items, opts = {}) => new Promise((res) => {
    const finish = once(res);
    const list = h('div', { class: 'picklist' });
    const input = h('input', { type: 'text', placeholder: opts.placeholder || 'Type to filter…', autocomplete: 'off', oninput: () => render() });
    function render() {
      const q = input.value.toLowerCase().trim();
      const hits = items.filter((i) => !q || (i.label + ' ' + (i.sub || '')).toLowerCase().includes(q)).slice(0, 150);
      list.replaceChildren(...hits.map((i) => h('button', { type: 'button', class: 'item', onclick: () => finish(i.id) },
        i.badge && h('span', { class: 'badge' }, i.badge), h('span', { class: 'grow' }, h('b', {}, i.label), i.sub && h('small', {}, i.sub)))));
      if (!hits.length) list.append(h('p', { class: 'muted' }, items.length ? 'Nothing matches.' : opts.empty || 'Nothing here yet.'));
    }
    render();
    open(h('div', {}, h('h2', {}, title), opts.message && h('p', { class: 'muted' }, opts.message), items.length > 6 && input, list,
      h('div', { class: 'row end' }, (opts.actions || []).map(([label, action]) => h('button', { type: 'button', onclick: () => finish({ action }) }, label)),
        h('button', { type: 'button', class: 'ghost', onclick: () => finish(null) }, 'Close'))), finish);
    if (items.length > 6) input.focus();
  });

  /* build(finish) returns the dialog's content; resolves with whatever finish() is given. */
  ui.custom = (build) => new Promise((res) => { const finish = once(res); open(build(finish), finish); });

  ui.info = (title, content) => new Promise((res) => {
    const finish = once(res);
    open(h('div', {}, h('h2', {}, title), content, h('div', { class: 'row end' }, h('button', { type: 'button', class: 'primary', onclick: () => finish(true) }, 'Close'))), finish);
  });
})(window.SB);
