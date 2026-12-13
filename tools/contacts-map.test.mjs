// CSV to contact fields mapping, vCard/CSV export, and csv-table integration (ask-18968).
// Run: node --test tools/contacts-map.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONTACT_FIELDS,
  guessContactMapping,
  mapRowsToContacts,
  mappingSummary,
  contactsToVcard,
  contactsToCsv,
} from '../void-live-deploy/lib/contacts-map.js';
import csvTable, { contactMapIntent, csvIntent } from '../void-live-deploy/skills/csv-table.js';

test('guessContactMapping matches header synonyms and avoids duplicates', () => {
  assert.deepEqual(
    guessContactMapping(['Full Name', 'E-mail', 'Mobile']),
    ['name', 'email', 'phone'],
  );
  assert.deepEqual(
    guessContactMapping(['First Name', 'Surname', 'Organization', 'Job Title', 'Address', 'URL', 'Comments']),
    ['first_name', 'last_name', 'company', 'title', 'address', 'website', 'notes'],
  );
  assert.deepEqual(
    guessContactMapping(['Name', 'Contact Name', 'Notes']),
    ['name', '', 'notes'],
  );
});

test('guessContactMapping sniffs unlabeled columns from sample values', () => {
  const headers = ['Col A', 'Col B', 'Col C', 'Col D'];
  const samples = [
    ['Ann Lee', 'ann@example.com', '+1 555-010-2000', 'https://example.com'],
    ['Bo Kim', 'bo@example.org', '(555) 234-5678', 'https://example.org'],
  ];
  assert.deepEqual(guessContactMapping(headers, samples), ['', 'email', 'phone', 'website']);
});

test('mapRowsToContacts builds contacts, synthesizes full name, and drops empty rows', () => {
  const rows = [
    ['First', 'Last', 'Mail', 'Extra'],
    ['Ann', 'Lee', 'ann@example.com', 'ignored'],
    ['', '', '', 'only ignored'],
    ['Bo', '', 'bo@example.org', 'x'],
  ];
  const contacts = mapRowsToContacts(rows, ['first_name', 'last_name', 'email', '']);
  assert.deepEqual(contacts, [
    { first_name: 'Ann', last_name: 'Lee', email: 'ann@example.com', name: 'Ann Lee' },
    { first_name: 'Bo', email: 'bo@example.org', name: 'Bo' },
  ]);
});

test('mappingSummary formats mapped labels and headers cleanly', () => {
  assert.equal(
    mappingSummary(['Full Name', 'E-mail', 'Mobile', 'Tag'], ['name', 'email', 'phone', '']),
    'Name=Full Name, Email=E-mail, Phone=Mobile',
  );
});

test('contactsToVcard and contactsToCsv serialize and escape properly', () => {
  const contacts = [
    {
      name: 'Ann Lee',
      email: 'ann@example.com',
      phone: '555-0100',
      company: 'Acme, Inc.',
      notes: 'VIP; follow up\nnext week',
    },
  ];
  const vcf = contactsToVcard(contacts);
  assert.ok(vcf.includes('BEGIN:VCARD\r\nVERSION:3.0\r\n'));
  assert.ok(vcf.includes('FN:Ann Lee\r\n'));
  assert.ok(vcf.includes('N:Lee;Ann;;;\r\n'));
  assert.ok(vcf.includes('EMAIL;TYPE=INTERNET:ann@example.com\r\n'));
  assert.ok(vcf.includes('TEL;TYPE=CELL:555-0100\r\n'));
  assert.ok(vcf.includes('ORG:Acme\\, Inc.\r\n'));
  assert.ok(vcf.includes('NOTE:VIP\\; follow up\\nnext week\r\n'));
  assert.ok(vcf.endsWith('END:VCARD\r\n'));

  const csv = contactsToCsv(contacts);
  assert.equal(
    csv,
    'name,email,phone,company,notes\nAnn Lee,ann@example.com,555-0100,"Acme, Inc.","VIP; follow up\nnext week"',
  );
  assert.equal(contactsToVcard([]), '');
  assert.equal(contactsToCsv([]), '');
});

test('csv-table contactMapIntent, examples, and nearMisses behave properly', () => {
  assert.ok(CONTACT_FIELDS.some((f) => f.id === 'email'));
  assert.deepEqual(contactMapIntent('map a csv to contact fields'), { rows: null, contactMode: true });
  assert.deepEqual(contactMapIntent('map csv to contacts: name,email ⏎ ann,ann@example.com'), {
    rows: [['name', 'email'], ['ann', 'ann@example.com']],
    contactMode: true,
  });
  assert.equal(csvIntent('csv'), null);
  for (const ex of csvTable.examples) assert.equal(csvTable.match(ex.toLowerCase(), ex), true, ex);
  for (const nm of csvTable.nearMisses) assert.equal(csvTable.match(nm.toLowerCase(), nm), false, nm);
});

function makeMockDom() {
  const mkEl = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      children: [],
      listeners: {},
      style: {},
      dataset: {},
      attrs: {},
      className: '',
      value: '',
      _text: '',
      get textContent() {
        return this._text || this.children.map((c) => c.textContent).join('');
      },
      set textContent(v) {
        this._text = String(v == null ? '' : v);
        this.children = [];
      },
      append(...items) { this.children.push(...items); },
      appendChild(c) { this.children.push(c); return c; },
      remove() {},
      addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k]; },
      click() { for (const fn of this.listeners.click || []) fn({ preventDefault() {}, stopPropagation() {} }); },
      trigger(ev, e = {}) { for (const fn of this.listeners[ev] || []) fn({ preventDefault() {}, stopPropagation() {}, ...e }); },
      findAll(pred) {
        const out = [];
        if (pred(this)) out.push(this);
        for (const c of this.children) if (c && typeof c.findAll === 'function') out.push(...c.findAll(pred));
        return out;
      },
    };
    return node;
  };
  const doc = {
    body: mkEl('body'),
    createElement: (tag) => mkEl(tag),
  };
  const things = {};
  let selectedId = null;
  const stageEl = mkEl('div');
  stageEl.clientWidth = 1000; stageEl.clientHeight = 700;
  const stageApi = {
    stage: stageEl,
    things: () => things,
    selected: () => selectedId,
    select: (id) => { selectedId = id; },
    bindDrag: () => {},
    save: () => {},
    render: () => {
      stageEl.children = [];
      for (const th of Object.values(things)) {
        if (th.kind === 'csvtable') csvTable.stageKinds.csvtable.mount(th, stageApi);
      }
    },
  };
  return { doc, stageEl, stageApi, things };
}

test('csv-table Contacts mode renders mappings, updates on select change, and supports paste', async () => {
  const prevDoc = globalThis.document;
  const { doc, stageEl, stageApi, things } = makeMockDom();
  globalThis.document = doc;
  try {
    let said = '';
    await csvTable.run('csv table', { stage: stageApi, say: (s) => { said = s; } });
    assert.match(said, /Contacts/i);
    const id = stageApi.selected();
    assert.ok(things[id]);

    const card = stageEl.children[0];
    const pasteBox = card.findAll((n) => n.className === 'csv-paste-box')[0];
    const loadBtn = card.findAll((n) => n.className === 'csv-paste-load')[0];
    assert.ok(pasteBox && loadBtn);
    pasteBox.value = 'Full Name,E-mail,Mobile\nAnn Lee,ann@example.com,555-0100';
    loadBtn.click();

    const updatedCard = stageEl.children[0];
    const contactsBtn = updatedCard.findAll((n) => n.className === 'csv-contacts')[0];
    assert.ok(contactsBtn);
    contactsBtn.click();

    const contactsCard = stageEl.children[0];
    const sum = contactsCard.findAll((n) => n.className === 'csv-contacts-map-summary')[0];
    const count = contactsCard.findAll((n) => n.className === 'csv-contacts-count')[0];
    assert.equal(sum.textContent, 'Name=Full Name, Email=E-mail, Phone=Mobile');
    assert.equal(count.textContent, '1 contact mapped');

    const selects = contactsCard.findAll((n) => n.className === 'csv-field-map');
    assert.equal(selects.length, 3);
    assert.deepEqual(selects.map((s) => s.value), ['name', 'email', 'phone']);

    // Changing a mapping select updates th.contactMap and summary
    selects[2].value = 'notes';
    selects[2].trigger('change');
    const remappedCard = stageEl.children[0];
    const sum2 = remappedCard.findAll((n) => n.className === 'csv-contacts-map-summary')[0];
    assert.equal(sum2.textContent, 'Name=Full Name, Email=E-mail, Notes=Mobile');
  } finally {
    globalThis.document = prevDoc;
  }
});
